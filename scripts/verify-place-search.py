"""Verify map search using Chrome, Vite, the Go API and a local Geoapify stub."""

import json
import math
import os
import re
import subprocess
import tempfile
import threading
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from pc_test_services import port, start


ROOT = Path(__file__).resolve().parents[1]
KEY = "local-geoapify-test-key"
TILE = (ROOT / "apps/desktop/node_modules/leaflet/dist/images/marker-icon.png").read_bytes()


class GeoapifyStub(BaseHTTPRequestHandler):
    def do_GET(self):
        request = urlsplit(self.path)
        params = parse_qs(request.query)
        text = params.get("text", [""])[0]
        if re.fullmatch(r"/v1/tile/osm-bright/\d+/\d+/\d+\.png", request.path) and params == {"apiKey": [KEY]}:
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.end_headers()
            self.wfile.write(TILE)
            return
        if request.path != "/v1/geocode/search" or any(
            params.get(key) != [value]
            for key, value in {"apiKey": KEY, "format": "json", "limit": "8", "lang": "zh"}.items()
        ):
            status, body = 400, {}
        elif text == "京都清水寺":
            status, body = 200, {"results": [{
                "place_id": "kiyomizu",
                "name": "清水寺",
                "formatted": "日本京都府京都市东山区",
                "lat": 34.9949,
                "lon": 135.785,
                "result_type": "amenity",
            }]}
        elif text == "服务故障":
            status, body = 502, {}
        elif text == "毫无结果":
            status, body = 200, {"results": []}
        else:
            status, body = 400, {}
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body, ensure_ascii=False).encode())

    def log_message(self, *_):
        pass


def verify(browser, url, width, disabled=False):
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    requests = []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        if not disabled:
            page.route("**/api/v1/config/map", lambda route: route.fulfill(status=503))
        page.goto(url)
        if width > 950:
            page.get_by_role("button", name="地图发现", exact=True).click()
        else:
            page.get_by_role("navigation", name="移动端导航").get_by_role("button", name="地图", exact=True).click()
        panel = page.get_by_role("region", name="地名与地址搜索")
        live = page.get_by_role("region", name="在线旅行地图")
        field = panel.get_by_role("searchbox", name="搜索地名或地址")
        submit = panel.get_by_role("button", name="搜索", exact=True)
        field.fill("  京  ")
        expect(submit).to_be_disabled()

        def search(query, status, by_enter=False):
            field.fill(query)
            with page.expect_response(lambda r: "/api/v1/places/search?" in r.url) as response:
                if by_enter:
                    field.press("Enter")
                else:
                    submit.click()
            result = response.value
            assert result.status == status, result.text()
            assert parse_qs(urlsplit(result.url).query) == {"query": [query.strip()]}
            assert KEY not in result.text()
            return result.json()

        if disabled:
            assert search("京都清水寺", 503)["error"]["code"] == "PROVIDER_NOT_CONFIGURED"
            expect(panel.get_by_role("alert")).to_contain_text("地点检索服务尚未配置")
            expect(page.get_by_text("巴黎示意图", exact=True)).to_be_visible()
            assert not any("/map/tiles/" in req for req in requests)
        else:
            expect(page.get_by_text("巴黎示意图", exact=True)).to_be_visible()
            page.unroute("**/api/v1/config/map")
            page.get_by_role("button", name="重试底图").click(timeout=5000)
            expect(live.get_by_role("link", name="Geoapify")).to_be_visible()
            expect(live.locator("img.leaflet-tile-loaded").first).to_be_visible()
            search("  京都清水寺  ", 200, by_enter=True)
            expect(panel.get_by_role("status")).to_have_text("找到 1 个地点")
            expect(panel.get_by_text("日本京都府京都市东山区")).to_be_visible()
            expect(panel.get_by_text("Places data © Geoapify, © OpenStreetMap contributors")).to_be_visible()
            expect(panel.get_by_role("link", name="在地图打开清水寺")).to_have_attribute(
                "href", "https://www.google.com/maps/search/?api=1&query=34.9949,135.785",
            )
            # The tile containing the selected result must load in the same page.
            scale = 1 << 15
            x = int((135.785 + 180) / 360 * scale)
            y = int((1 - math.asinh(math.tan(math.radians(34.9949))) / math.pi) / 2 * scale)
            panel.get_by_role("button", name="定位清水寺").click()
            expect(live.locator(f'img.leaflet-tile-loaded[src$="/15/{x}/{y}.png"]')).to_be_visible()
            expect(live.get_by_text("清水寺", exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            page.get_by_role("button", name="路线", exact=True).click()
            expect(live.locator(".leaflet-overlay-pane path")).to_be_visible()
            expect(live.get_by_text("清水寺", exact=True)).to_have_count(0)
            search("毫无结果", 200)
            expect(panel.get_by_role("status")).to_contain_text("没有匹配地点")
            assert search("服务故障", 502)["error"]["code"] == "PROVIDER_UNAVAILABLE"
            expect(panel.get_by_role("alert")).to_contain_text("仍可浏览精选景点")
            expect(field).to_have_value("服务故障")
            search("京都清水寺", 200)
            expect(panel.get_by_role("link", name="在地图打开清水寺")).to_be_visible()
            page.route("**/api/v1/map/tiles/**", lambda route: route.fulfill(status=502))
            panel.get_by_role("button", name="定位清水寺").click()
            expect(page.get_by_text("巴黎示意图", exact=True)).to_be_visible()
            expect(panel.get_by_role("link", name="在地图打开清水寺")).to_be_visible()
            page.unroute("**/api/v1/map/tiles/**")
            page.get_by_role("button", name="重试底图").click()
            expect(live.locator(f'img.leaflet-tile-loaded[src$="/15/{x}/{y}.png"]')).to_be_visible()
            page.get_by_role("button", name="返回巴黎地图").click()
            expect(live.locator(".tv-live-marker")).to_have_count(8)
        assert all(KEY not in req and "apiKey=" not in req for req in requests)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert not errors, errors
    finally:
        page.close()


def main():
    with tempfile.TemporaryDirectory() as temp, ExitStack() as stack:
        temp = Path(temp)
        binary = temp / ("travelverse-api.exe" if os.name == "nt" else "travelverse-api")
        api_dir = ROOT / "services" / "api"
        subprocess.run(["go", "build", "-o", str(binary), "./cmd/api"], cwd=api_dir, check=True)
        upstream = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), GeoapifyStub))
        threading.Thread(target=upstream.serve_forever, daemon=True).start()
        stack.callback(upstream.shutdown)
        env = dict(os.environ, DATABASE_URL="", REDIS_URL="", TRAVELVERSE_ENV="development",
                   TRAVELVERSE_PLACES_PROVIDER="geoapify", TRAVELVERSE_RATE_LIMIT="60",
                   GEOAPIFY_BASE_URL=f"http://127.0.0.1:{upstream.server_port}",
                   GEOAPIFY_MAPS_BASE_URL=f"http://127.0.0.1:{upstream.server_port}")
        runs = ((ROOT / "apps" / "web", 1440, False), (ROOT / "apps" / "desktop", 390, False),
                (ROOT / "apps" / "web", 390, True))
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="chrome")
            for app, width, disabled in runs:
                with ExitStack() as services:
                    api_port, web_port = port(), port()
                    api_origin = f"http://127.0.0.1:{api_port}"
                    web_origin = f"http://127.0.0.1:{web_port}"
                    start(services, [str(binary)], api_dir,
                          dict(env, TRAVELVERSE_API_ADDR=f"127.0.0.1:{api_port}", GEOAPIFY_API_KEY="" if disabled else KEY),
                          api_origin + "/api/v1/health", temp / "api.log")
                    start(services, ["node", "node_modules/vite/bin/vite.js", "--port", str(web_port), "--strictPort"],
                          app, dict(env, TRAVELVERSE_API_ORIGIN=api_origin), web_origin, temp / "vite.log")
                    verify(browser, web_origin, width, disabled)
                    print(f"PASS {app.name} {width}px (Geoapify {'disabled' if disabled else 'stub'})", flush=True)
            browser.close()


if __name__ == "__main__":
    main()
