"""Exercise built PC and web apps against their own temporary Go API and admin."""
import argparse
import os
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from pc_test_services import port, start

ROOT = Path(__file__).resolve().parents[1]


def button(page, name):
    return page.get_by_role("button", name=name, exact=True).first


def search(page, query):
    field = page.get_by_role("searchbox", name="搜索目的地或景点")
    field.fill(query)
    field.press("Enter")
    expect(page.locator(".tv-search-results")).to_have_attribute("aria-busy", "false")


def pc_acceptance(browser, url, logs, out):
    errors = []
    page = browser.new_page(locale="zh-CN", viewport={"width": 1280, "height": 800})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    expect(page.locator(".tv-hero")).to_be_visible()
    page.screenshot(path=out / "home.png")
    search(page, "无匹配目的地000")
    expect(page.get_by_text("没有找到匹配的目的地")).to_be_visible()
    expect(page.get_by_role("searchbox", name="搜索目的地或景点")).to_have_value("无匹配目的地000")
    responses = []
    page.on("response", lambda r: responses.append(r) if "/api/v1/" in r.url else None)
    search(page, "清水寺")
    card = page.locator(".tv-place-card").filter(has_text="京都")
    expect(card).to_contain_text("春季适配")
    expect(card).to_contain_text("时效未知")
    button(page, "查看京都攻略").click()
    expect(page.locator(".tv-guide")).to_contain_text("适游季节")
    expect(page.locator(".tv-guide-source")).to_contain_text("样本数据")
    expect(page.locator(".tv-route-panel")).to_contain_text("人均预算估算")
    button(page, "用这条路线规划").click()
    title = page.get_by_label("行程名称")
    days = page.get_by_label("出行天数")
    people = page.get_by_label("同行人数")
    total = page.get_by_label("总预算（元）")
    title.fill("   ")
    days.fill("15")
    people.fill("0")
    total.fill("12.345")
    button(page, "保存行程").click()
    expect(page.locator(".tv-composer [aria-invalid=true]")).to_have_count(4)
    assert not [r for r in responses if r.request.method == "POST"]
    title.fill("京都周末验收")
    days.fill("3")
    people.fill("2")
    total.fill("3000.01")
    page.route("**/api/v1/trips", lambda route: route.fulfill(status=500, json={"error": {"message": "本次保存失败"}}))
    button(page, "保存行程").click()
    expect(page.get_by_role("alert")).to_contain_text("本次保存失败")
    expect(title).to_have_value("京都周末验收")
    expect(total).to_have_value("3000.01")
    assert page.evaluate("localStorage.getItem('travelverse.desktop.local-trips')") is None
    page.unroute("**/api/v1/trips")
    with page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/trips")) as created:
        button(page, "保存行程").click()
    assert created.value.status == 201
    expect(page.get_by_role("heading", name="京都周末验收")).to_be_visible()
    expect(page.locator(".workspace-budget")).to_contain_text("1,500")
    expect(page.locator(".workspace-budget")).to_contain_text("1,800")
    trace = created.value.headers["x-trace-id"]
    assert len([r for r in responses if r.ok and r.headers.get("x-trace-id") == trace]) >= 3
    lines = logs.read_text(encoding="utf-8", errors="replace").splitlines()
    for name in ["destination_search", "destination_view", "trip_created"]:
        assert any(f"trace_id={trace} event={name} resource_id=" in line for line in lines), name
    print(f"PASS search, provenance, field errors, retry, budget, trace_id={trace}", flush=True)
    for width, height in [(1024, 700), (1280, 800), (1440, 900), (1920, 1080)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if width == 1280:
            page.screenshot(path=out / "trip.png", full_page=True)
    page.evaluate("""() => {
        for (const [key, value] of Object.entries({'local-trips':[null,{}], favorites:{}, 'favorite-places':[null],
            collection:[null,{}], city:{}, ideas:[{}]})) localStorage.setItem('travelverse.desktop.'+key,JSON.stringify(value));
    }""")
    page.reload()
    expect(page.locator(".tv-hero")).to_be_visible()
    button(page, "我的行程").click()
    expect(page.locator(".tv-trip-list")).to_contain_text("京都周末验收")
    assert not errors, errors
    page.close()
    print("PASS four PC window sizes and recovery from damaged local storage", flush=True)

    # Exercise the failure screen without removing files from an installation.
    page = browser.new_page(locale="zh-CN", viewport={"width": 1024, "height": 700})
    page.add_init_script("""window.__TAURI_INTERNALS__ = {invoke: async (command, args) => {
        if (command === 'api_status') throw new Error('not ready');
        if (command === 'restart_api') return {status:'ok'};
        if (command !== 'api_request') throw new Error(command);
        const response = await fetch(args.path, {method: args.method, headers: args.headers,
          body: args.body ? JSON.stringify(args.body) : undefined});
        return {status:response.status,body:await response.json()};
    }}""")
    page.goto(url)
    expect(page.get_by_role("alert")).to_contain_text("本地旅行服务")
    button(page, "重新启动服务").click()
    expect(page.locator(".tv-hero")).to_be_visible()
    expect(page.get_by_text("本地演示", exact=False).first).to_be_visible()
    for width, height in [(942, 589), (754, 515), (1024, 700)]:
        page.set_viewport_size({"width": width, "height": height})
        expect(page.get_by_role("navigation", name="探索导航")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
    search(page, "台北")
    button(page, "查看台北攻略").click()
    button(page, "用这条路线规划").click()
    page.get_by_label("保存位置").select_option("local")
    page.get_by_label("行程名称").fill("保留在本机")
    button(page, "保存行程").click()
    expect(page.get_by_role("heading", name="保留在本机")).to_be_visible()
    expect(page.get_by_text("本机行程", exact=True)).to_be_visible()
    page.close()
    print("PASS simulated local service failure, retry and explicit local save", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dev", action="store_true", help="use Vite dev servers instead of built assets")
    parser.add_argument("--quick", action="store_true", help="only run the additional PC acceptance cases")
    args = parser.parse_args()
    out = ROOT / ".superpowers" / "pc-qa" / ("dev" if args.dev else "production")
    out.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as temp, ExitStack() as stack:
        binary = Path(temp) / ("pc-api.exe" if os.name == "nt" else "pc-api")
        api_dir = ROOT / "services" / "api"
        subprocess.run(["go", "build", "-o", str(binary), "./cmd/api"], cwd=api_dir, check=True)
        env = dict(os.environ, DATABASE_URL="", REDIS_URL="", GEOAPIFY_API_KEY="", TRAVELVERSE_ENV="development",
                   TRAVELVERSE_PLACES_PROVIDER="off", TRAVELVERSE_RATE_LIMIT="1000", TRAVELVERSE_API_ADDR=f"127.0.0.1:{port()}")
        env["TRAVELVERSE_API_ORIGIN"] = "http://" + env["TRAVELVERSE_API_ADDR"]
        start(stack, [str(binary)], api_dir, env, env["TRAVELVERSE_API_ORIGIN"] + "/api/v1/health", out / "api.log")
        urls = {}
        for app in (["desktop"] if args.quick else ["admin", "desktop", "web"]):
            number = str(port())
            urls[app] = f"http://127.0.0.1:{number}"
            start(stack, ["node", "node_modules/vite/bin/vite.js", *([] if args.dev else ["preview"]),
                          "--host", "127.0.0.1", "--port", number, "--strictPort"],
                  ROOT / "apps" / app, env, urls[app] + "/api/v1/health", out / f"{app}.log")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="chrome")
            pc_acceptance(browser, urls["desktop"], out / "api.log", out)
            browser.close()
        if not args.quick:
            for app in ("desktop", "web"):
                print(f"Running {app} from {urls[app]}", flush=True)
                subprocess.run([sys.executable, str(ROOT / "scripts" / "verify-browser-flow.py")], check=True,
                    env=dict(env, TRAVELVERSE_TEST_WEB_URL=urls[app], TRAVELVERSE_TEST_ADMIN_URL=urls["admin"],
                             TRAVELVERSE_TEST_SCREENSHOT=str(out / f"{app}-390.png")))


if __name__ == "__main__":
    main()
