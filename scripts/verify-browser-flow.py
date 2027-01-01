"""Run with Python Playwright and Chrome against Vite proxied to a development Go API."""

import os

from playwright.sync_api import expect, sync_playwright


WEB = os.environ.get("TRAVELVERSE_TEST_WEB_URL", "http://127.0.0.1:4173")
ADMIN = os.environ.get("TRAVELVERSE_TEST_ADMIN_URL", "http://127.0.0.1:5173")


def button(page, name):
    return page.get_by_role("button", name=name, exact=True).first


def heading(page, name):
    expect(page.get_by_role("heading", name=name, exact=True).first).to_be_visible()


def search(page, term):
    field = page.get_by_role("searchbox", name="搜索目的地或景点")
    field.fill(term)
    with page.expect_response(lambda r: "/api/v1/destinations?query=" in r.url) as response:
        field.press("Enter")
    assert response.value.ok


def open_trip(page, name):
    button(page, "我的行程").click()
    page.locator(".tv-trip-list").get_by_role("button", name=name).click()
    heading(page, name)


def check_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


def expense_form(page, name, amount):
    page.get_by_label("费用名称").fill(name)
    page.get_by_label("费用金额", exact=False).fill(amount)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    context = browser.new_context(locale="zh-CN", viewport={"width": 1440, "height": 930})
    errors = []
    context.on("page", lambda page: page.on("pageerror", lambda error: errors.append(str(error))))
    page = context.new_page()
    page.goto(WEB)
    search(page, "清水寺")
    button(page, "查看京都攻略").click()
    button(page, "景点").click()
    expect(page.get_by_role("link", name="在地图查看清水寺")).to_have_attribute("href", "https://www.google.com/maps/search/?api=1&query=34.9949,135.785")
    expect(page.locator(".tv-guide-source")).to_contain_text("样本数据")
    button(page, "收藏清水寺").click()
    expect(button(page, "取消收藏清水寺")).to_have_attribute("aria-pressed", "true")
    page.reload()
    button(page, "我的收藏").click()
    expect(button(page, "取消收藏清水寺")).to_be_visible()
    assert context.request.get(f"{WEB}/api/v1/favorites/pois").json()["items"][0]["id"] == "poi_kyoto_001"
    search(page, "清水寺")
    button(page, "查看京都攻略").click()
    button(page, "用这条路线规划").click()
    name = "路线验收京都"
    page.get_by_label("行程名称").fill(name)
    with page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/trips")) as response:
        button(page, "保存行程").click()
    assert response.value.status == 201
    created = response.value.json()
    trip_path = f"{WEB}/api/v1/trips/{created['id']}"
    expect(button(page, "下移清水寺")).to_be_enabled()
    button(page, "下移清水寺").click()
    expect(page.locator(".workspace-route-list h3")).to_have_text(["祇园白川", "清水寺"])
    button(page, "保存路线").click()
    expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
    page.get_by_role("combobox", name="清水寺安排天数").select_option("2")
    with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/route")) as response:
        button(page, "保存路线").click()
    assert response.value.ok
    expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
    page.reload()
    open_trip(page, name)
    button(page, "第 2 天").click()
    expect(page.locator(".workspace-route-list h3")).to_have_text(["清水寺"])
    button(page, "预算").click()
    expect(page.get_by_role("heading", name="人均参考")).to_be_visible()
    expect(page.get_by_text("还没有费用记录", exact=False)).to_be_visible()
    expense_form(page, "京都车票", "12.345")
    button(page, "保存费用").click()
    expect(page.get_by_role("alert")).to_contain_text("最多两位小数")
    expense_form(page, "京都车票", "125.50")
    page.get_by_label("费用性质").select_option("actual")
    def fail_budget_write(route):
        if route.request.method == "PUT":
            route.fulfill(status=500, json={"error": {"code": "INTERNAL_ERROR", "message": "暂时无法保存费用记录"}})
        else:
            route.continue_()

    page.route("**/budget", fail_budget_write)
    button(page, "保存费用").click()
    expect(page.get_by_role("alert")).to_contain_text("暂时无法保存费用记录")
    expect(page.get_by_label("费用名称")).to_have_value("京都车票")
    expect(page.get_by_label("费用金额", exact=False)).to_have_value("125.50")
    expect(page.get_by_label("费用性质")).to_have_value("actual")
    page.unroute("**/budget", fail_budget_write)
    button(page, "保存费用").click()
    expect(page.get_by_text("费用已保存", exact=True)).to_be_visible()
    assert context.request.get(trip_path + "/budget").json()["expenses"][0]["amount_minor"] == 12550
    page.reload()
    open_trip(page, name)
    button(page, "预算").click()
    button(page, "编辑京都车票").click()
    expense_form(page, "往返车票", "180.02")
    button(page, "保存费用").click()
    expect(button(page, "编辑往返车票")).to_be_visible()
    budget_stale = context.new_page()
    budget_stale.goto(WEB)
    open_trip(budget_stale, name)
    button(budget_stale, "预算").click()
    button(budget_stale, "编辑往返车票").click()
    expense_form(budget_stale, "冲突草稿", "99")
    page.once("dialog", lambda dialog: dialog.accept())
    button(page, "删除往返车票").click()
    expect(page.get_by_text("费用已删除", exact=True)).to_be_visible()
    with budget_stale.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/budget")) as response:
        button(budget_stale, "保存费用").click()
    assert response.value.status == 409
    expect(budget_stale.get_by_role("alert")).to_contain_text("已填写的费用仍保留")
    budget_stale.once("dialog", lambda dialog: dialog.accept())
    button(budget_stale, "载入最新费用").click()
    expect(budget_stale.get_by_text("已载入最新费用", exact=True)).to_be_visible()
    expect(budget_stale.get_by_label("费用名称")).to_have_value("冲突草稿")
    expect(budget_stale.get_by_role("heading", name="添加费用")).to_be_visible()
    button(budget_stale, "取消编辑").click()
    budget_stale.close()
    assert context.request.get(trip_path + "/budget").json()["expenses"] == []
    print("PASS 预算金额校验、保存失败重试、添加修改删除、刷新回读和并发冲突", flush=True)
    button(page, "路线").click()

    stale = context.new_page()
    stale.goto(WEB)
    open_trip(stale, name)
    expect(button(stale, "移除祇园白川")).to_be_visible()
    stale.get_by_role("combobox", name="祇园白川安排天数").select_option("3")
    button(page, "第 2 天").click()
    button(page, "移除清水寺").click()
    button(page, "保存路线").click()
    expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
    with stale.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/route")) as response:
        button(stale, "保存路线").click()
    assert response.value.status == 409
    expect(stale.get_by_role("alert")).to_contain_text("本次修改仍在这里")
    button(stale, "第 3 天").click()
    expect(stale.locator(".workspace-route-list h3")).to_have_text(["祇园白川"])
    stale.once("dialog", lambda dialog: dialog.accept())
    button(stale, "载入服务端路线").click()
    expect(stale.get_by_text("已载入最新路线", exact=True)).to_be_visible()
    button(stale, "第 1 天").click()
    expect(stale.locator(".workspace-route-list h3")).to_have_text(["祇园白川"])
    expect(button(stale, "保存路线")).to_be_disabled()
    assert context.request.get(trip_path).json()["version"] == created["version"] + 3

    guest = browser.new_context()
    try:
        assert guest.request.get(f"{WEB}/api/v1/trips").json()["items"] == []
        assert guest.request.get(trip_path).status == 404
        assert guest.request.get(trip_path + "/budget").status == 404
        assert guest.request.get(f"{WEB}/api/v1/favorites/pois").json()["items"] == []
        assert guest.request.put(trip_path + "/route", data={"items": []}, headers={"If-Match": "1"}).status == 404
    finally:
        guest.close()
    print("PASS 真实 API 创建、排序、移动、刷新、冲突重载和访客隔离", flush=True)

    button(page, "我的收藏").click()
    button(page, "取消收藏清水寺").click()
    expect(page.get_by_text("还没有景点收藏", exact=False)).to_be_visible()
    page.reload()
    button(page, "我的收藏").click()
    expect(page.get_by_text("还没有景点收藏", exact=False)).to_be_visible()
    page.route("**/api/v1/destinations?query=*", lambda route: route.abort())
    field = page.get_by_role("searchbox", name="搜索目的地或景点")
    field.fill("富士山")
    field.press("Enter")
    expect(page.get_by_text("暂时无法联网搜索", exact=False)).to_be_visible()
    expect(button(page, "查看富士山攻略")).to_be_visible()
    page.unroute("**/api/v1/destinations?query=*")
    print("PASS 景点检索、收藏、移除、刷新和搜索断网回退", flush=True)

    search(page, "清迈")
    button(page, "收藏清迈").click()
    page.reload()
    button(page, "我的收藏").click()
    expect(button(page, "查看清迈攻略")).to_be_visible()
    button(page, "查看清迈攻略").click()
    button(page, "用这条路线规划").click()
    for option in page.get_by_role("checkbox").all():
        option.uncheck()
    page.get_by_label("行程名称").fill("空白清迈")
    with page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/trips")) as response:
        button(page, "保存行程").click()
    assert response.value.status == 201 and response.value.json()["items"] == []
    expect(page.get_by_text("这一天还没有安排")).to_be_visible()

    search(page, "富士山")
    button(page, "查看富士山攻略").click()
    button(page, "用这条路线规划").click()
    page.get_by_label("行程名称").fill("本机富士山")
    button(page, "保存行程").click()
    heading(page, "本机富士山")
    expect(page.get_by_text("本机行程", exact=True)).to_be_visible()
    expect(button(page, "移除河口湖")).to_be_visible()
    button(page, "移除河口湖").click()
    button(page, "保存路线").click()
    button(page, "预算").click()
    expense_form(page, "本机住宿", "80")
    button(page, "保存费用").click()
    expect(page.get_by_text("费用已保存", exact=True)).to_be_visible()
    page.reload()
    open_trip(page, "本机富士山")
    expect(button(page, "移除河口湖")).to_have_count(0)
    button(page, "预算").click()
    expect(button(page, "编辑本机住宿")).to_be_visible()
    print("PASS 本机路线和费用写入回读、目录目的地收藏、空白行程", flush=True)

    for width in (390, 320):
        page.set_viewport_size({"width": width, "height": 844})
        page.reload()
        button(page, "旅行快捷操作").click()
        page.get_by_role("dialog").get_by_role("button", name="我的行程", exact=True).click()
        page.locator(".tv-trip-list").get_by_role("button", name=name).click()
        heading(page, name)
        button(page, "第 2 天").click()
        page.get_by_role("combobox", name="加入第 2 天").select_option("poi_kyoto_001")
        button(page, "添加地点").click()
        check_overflow(page)
        if width == 390 and os.environ.get("TRAVELVERSE_TEST_SCREENSHOT"):
            page.evaluate("window.scrollTo(0, 0)")
            page.screenshot(path=os.environ["TRAVELVERSE_TEST_SCREENSHOT"], full_page=True)
        button(page, "保存路线").click()
        expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
        button(page, "移除清水寺").click()
        button(page, "保存路线").click()
        expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
        button(page, "预算").click()
        expect(page.get_by_role("heading", name="添加费用")).to_be_visible()
        check_overflow(page)
    print("PASS 390px 和 320px 路线及预算编辑无横向溢出", flush=True)

    desktop = context.new_page()
    desktop.goto(WEB)
    button(desktop, "旅行广场").click()
    expect(desktop.get_by_text("示例动态", exact=False).first).to_be_visible()
    button(desktop, "发布动态").click()
    desktop.get_by_role("textbox", name="写一条旅行动态").fill("验收时在山间散步")
    button(desktop, "保存到本机").click()
    expect(desktop.get_by_text("动态已保存在本机")).to_be_visible()
    desktop.reload()
    button(desktop, "旅行广场").click()
    button(desktop, "搜索动态").click()
    desktop.get_by_role("searchbox", name="搜索动态").fill("山间散步")
    expect(desktop.locator(".tv-post")).to_have_count(1)
    desktop.locator(".tv-post").get_by_role("button", name="查看和写评论", exact=False).click()
    desktop.get_by_role("textbox", name="写评论").fill("本机评论验收")
    button(desktop, "发送").click()
    expect(desktop.get_by_text("本机评论验收")).to_be_visible()
    button(desktop, "随机旅行").click()
    button(desktop, "掷骰子").click()
    expect(button(desktop, "再掷一次")).to_be_visible()
    button(desktop, "旅行图鉴").click()
    expect(desktop.get_by_role("progressbar", name="旅行图鉴进度")).to_be_visible()
    button(desktop, "消息").click()
    heading(desktop, "欢迎加入行迹")
    print("PASS 本机社区发布、回读、搜索、评论和其他入口", flush=True)

    admin = context.new_page()
    admin.goto(ADMIN)
    expect(admin.get_by_role("cell", name="清水寺", exact=False)).to_be_visible()
    admin.get_by_label("搜索目的地").fill("")
    button(admin, "搜索").click()
    cities = admin.get_by_role("combobox", name="匹配目的地")
    cities.select_option("dest_taipei")
    expect(admin.get_by_role("cell", name="大稻埕", exact=False)).to_be_visible()
    cities.select_option("dest_chiang_mai")
    expect(admin.get_by_role("cell", name="契迪龙寺", exact=False)).to_be_visible()
    expect(admin.get_by_role("cell", name="时效未知").first).to_be_visible()
    print("PASS 后台切换目录和来源时效", flush=True)
    assert not errors, errors
    browser.close()
