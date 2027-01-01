"""Exercise every desktop screen and its main interactive controls."""

import os
import re
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from pc_test_services import port, start


ROOT = Path(__file__).resolve().parents[1]


def button(page, name, exact=True):
    return page.get_by_role("button", name=name, exact=exact).first


def heading(page, text):
    expect(page.locator("h1:visible").filter(has_text=text).first).to_be_visible()


def open_screen(page, name, screen_heading):
    button(page, name).click()
    heading(page, screen_heading)


def main():
    with tempfile.TemporaryDirectory() as temp, ExitStack() as stack:
        temp_path = Path(temp)
        api = temp_path / ("desktop-route-api.exe" if os.name == "nt" else "desktop-route-api")
        api_dir = ROOT / "services" / "api"
        subprocess.run(["go", "build", "-o", str(api), "./cmd/api"], cwd=api_dir, check=True)
        env = dict(
            os.environ,
            DATABASE_URL="",
            REDIS_URL="",
            GEOAPIFY_API_KEY="",
            TRAVELVERSE_ENV="development",
            TRAVELVERSE_PLACES_PROVIDER="off",
            TRAVELVERSE_RATE_LIMIT="1000",
            TRAVELVERSE_API_ADDR=f"127.0.0.1:{port()}",
        )
        env["TRAVELVERSE_API_ORIGIN"] = "http://" + env["TRAVELVERSE_API_ADDR"]
        start(
            stack,
            [str(api)],
            api_dir,
            env,
            env["TRAVELVERSE_API_ORIGIN"] + "/api/v1/health",
            temp_path / "api.log",
        )
        desktop_port = port()
        desktop_url = f"http://127.0.0.1:{desktop_port}"
        start(
            stack,
            [
                "node",
                "node_modules/vite/bin/vite.js",
                "preview",
                "--host",
                "127.0.0.1",
                "--port",
                str(desktop_port),
                "--strictPort",
            ],
            ROOT / "apps" / "desktop",
            env,
            desktop_url + "/api/v1/health",
            temp_path / "desktop.log",
        )

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel="chrome")
            page = browser.new_page(locale="zh-CN", viewport={"width": 1440, "height": 930})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(desktop_url)

            # Welcome and discovery
            button(page, "行迹 TRAVELVERSE 欢迎页").click()
            heading(page, "去旅行吧")
            button(page, "开启旅程").click()
            expect(page.locator(".tv-hero")).to_be_visible()
            page.get_by_role("button", name=re.compile("切换出发地")).click()
            page.get_by_role("group", name="选择出发城市").get_by_role(
                "button", name="上海", exact=True
            ).click()
            assert "上海" in page.get_by_role("button", name=re.compile("切换出发地")).inner_text()

            # Planner route and all form controls
            open_screen(page, "行程规划", "行程规划")
            page.get_by_role("button", name="交换出发地和目的地").click()
            page.get_by_label("出发日期").fill("2027-03-01")
            page.get_by_label("返程日期").fill("2027-03-04")
            minimum = page.get_by_role("slider", name="最低预算")
            maximum = page.get_by_role("slider", name="最高预算")
            minimum.fill("2000")
            maximum.fill("7000")
            button(page, "生成行程方案").click()
            expect(page.locator(".tv-plan-result")).to_be_visible()
            button(page, "保存行程").click()
            heading(page, "我的行程")

            # The standalone example workspace remains reachable.
            open_screen(page, "行程工作台", "京都慢行")
            button(page, "第 2 天").click()
            expect(page.get_by_text("这一天还没有安排", exact=True)).to_be_visible()
            button(page, "预算").click()
            expect(page.get_by_text("预算上限", exact=True)).to_be_visible()
            button(page, "路线").click()
            button(page, "我的行程").click()
            heading(page, "我的行程")

            # Map route, preview modes and selected places.
            open_screen(page, "地图发现", "地图发现")
            for mode in ("地图", "精选", "路线"):
                button(page, mode).click()
                expect(page.get_by_role("button", name=mode, exact=True)).to_have_attribute(
                    "aria-pressed", "true"
                )
            button(page, "埃菲尔铁塔", exact=True).click()
            expect(page.get_by_text("埃菲尔铁塔", exact=True).first).to_be_visible()

            # Community, random, gallery, messages and profile.
            open_screen(page, "旅行广场", "旅行广场")
            for tab in ("广场", "关注", "推荐"):
                button(page, tab).click()
            button(page, "发布动态").click()
            page.get_by_role("textbox", name="写一条旅行动态").fill("桌面路由验收动态")
            button(page, "保存到本机").click()
            expect(page.get_by_text("动态已保存在本机", exact=True)).to_be_visible()
            button(page, "搜索动态").click()
            page.get_by_role("searchbox", name="搜索动态").fill("桌面路由验收")
            expect(page.locator(".tv-post")).to_have_count(1)
            button(page, "随机旅行", exact=True).click()
            heading(page, "随机旅行")
            button(page, "掷骰子").click()
            expect(button(page, "再掷一次")).to_be_visible()
            button(page, "旅行图鉴", exact=True).click()
            heading(page, "旅行图鉴")
            expect(page.get_by_role("progressbar", name="旅行图鉴进度")).to_be_visible()
            button(page, "消息", exact=True).click()
            heading(page, "消息")
            expect(page.get_by_text("欢迎加入行迹", exact=True)).to_be_visible()
            page.get_by_role("button", name="旅行的猫咪", exact=False).click()
            heading(page, "我的")
            button(page, "设置", exact=True).click()
            expect(page.get_by_text("收藏和示例动态保存在当前设备。")).to_be_visible()

            # Search, detail tabs, POI favorite and create route.
            button(page, "首页", exact=True).click()
            search = page.get_by_role("searchbox", name="搜索目的地或景点")
            search.fill("京都")
            search.press("Enter")
            expect(page.locator(".tv-search-results")).to_be_visible()
            button(page, "查看京都攻略").click()
            heading(page, "京都")
            for tab in ("攻略", "行程", "景点", "美食", "住宿", "避雷"):
                button(page, tab).click()
                expect(page.get_by_role("button", name=tab, exact=True)).to_have_attribute(
                    "aria-pressed", "true"
                )
            button(page, "景点").click()
            button(page, "收藏清水寺").click()
            expect(button(page, "取消收藏清水寺")).to_be_visible()
            button(page, "用这条路线规划").click()
            heading(page, "创建行程")
            page.get_by_label("行程名称").fill("PC 全路由验收")
            page.get_by_label("总预算（元）").fill("3000.01")
            with page.expect_response(
                lambda response: response.request.method == "POST"
                and response.url.endswith("/trips")
            ):
                button(page, "保存行程").click()
            heading(page, "PC 全路由验收")

            # Route and budget workspace controls.
            button(page, "第 2 天").click()
            page.get_by_role("combobox", name="加入第 2 天").select_option("poi_kyoto_002")
            button(page, "添加地点").click()
            button(page, "保存路线").click()
            expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
            button(page, "预算").click()
            expect(page.get_by_role("heading", name="添加费用")).to_be_visible()
            page.get_by_label("费用名称").fill("桌面验收交通")
            page.get_by_label("费用金额", exact=False).fill("120.50")
            page.get_by_label("费用分类").select_option("transport")
            page.get_by_label("费用性质").select_option("actual")
            button(page, "保存费用").click()
            expect(page.get_by_text("费用已保存", exact=True)).to_be_visible()
            button(page, "编辑桌面验收交通").click()
            page.get_by_label("费用金额", exact=False).fill("130.50")
            button(page, "保存费用").click()
            expect(button(page, "编辑桌面验收交通")).to_be_visible()
            page.once("dialog", lambda dialog: dialog.accept())
            button(page, "删除桌面验收交通").click()
            expect(page.get_by_text("费用已删除", exact=True)).to_be_visible()

            # Favorites and trip list remain reachable after writes.
            button(page, "我的收藏", exact=True).click()
            heading(page, "我的收藏")
            expect(button(page, "取消收藏清水寺")).to_be_visible()
            button(page, "我的行程", exact=True).click()
            heading(page, "我的行程")
            expect(page.get_by_text("PC 全路由验收", exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert not errors, errors
            print("PASS all desktop route screens and primary controls", flush=True)
            browser.close()


if __name__ == "__main__":
    main()
