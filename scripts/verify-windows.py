"""Windows-only acceptance for the built EXE or a fresh per-user NSIS installation."""
import argparse
import ctypes
import os
import subprocess
import tempfile
import time
import winreg
from contextlib import contextmanager
from pathlib import Path
from urllib.request import urlopen

import psutil
from playwright.sync_api import expect, sync_playwright
from pc_test_services import port, stop

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "apps/desktop/src-tauri/target/release"
OUT = ROOT / ".superpowers/pc-qa/windows"


def wait_for(fn, seconds=20):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        result = fn()
        if result:
            return result
        time.sleep(0.2)
    raise TimeoutError(f"Timed out waiting for {fn.__name__}")


def installed():
    subkey = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\行迹 TRAVELVERSE"
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, subkey):
            return True
    except FileNotFoundError:
        return False


@contextmanager
def package(temp, installer):
    if not installer:
        yield RELEASE / "travelverse.exe"
        return
    if installed() or (Path(os.environ["LOCALAPPDATA"]) / "行迹 TRAVELVERSE").exists():
        raise RuntimeError("Existing Travelverse installation detected. Use a clean Windows user for installer QA.")
    target = temp / "行迹 PC Test"
    setup = next((RELEASE / "bundle/nsis").glob("*x64*setup.exe"))
    # NSIS consumes everything after /D=, including spaces. Quoting the entire
    # argument would make it ignore the requested installation directory.
    subprocess.run(f'"{setup}" /S /D={target}', check=True, timeout=100)
    uninstaller = target / "uninstall.exe"
    exe = target / "travelverse.exe"
    try:
        assert exe.is_file() and (target / "travelverse-api.exe").is_file() and uninstaller.is_file()
        assert installed()
        print(f"PASS NSIS per-user install in a clean directory, {setup.name}", flush=True)
        yield exe
    finally:
        if uninstaller.is_file():
            subprocess.run(f'"{uninstaller}" /S _?={target}', check=True, timeout=60)
            wait_for(lambda: not exe.exists() and not (target / "travelverse-api.exe").exists() and not installed())
            print("PASS NSIS removed both executables and registration", flush=True)


def close_app(process):
    user32 = ctypes.windll.user32
    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def close_window(hwnd, _):
        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(ctypes.c_void_p(hwnd), ctypes.byref(pid))
        if pid.value == process.pid and user32.IsWindowVisible(ctypes.c_void_p(hwnd)):
            user32.PostMessageW(ctypes.c_void_p(hwnd), 0x0010, 0, 0)  # WM_CLOSE
        return True
    user32.EnumWindows(close_window, 0)
    process.wait(timeout=12)
    assert process.returncode == 0


@contextmanager
def run_app(playwright, exe, temp):
    number = port()
    env = dict(os.environ, WEBVIEW2_USER_DATA_FOLDER=str(temp / "webview-profile"),
               WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=f"--remote-debugging-port={number} --remote-debugging-address=127.0.0.1",
               PATH=os.environ["SystemRoot"] + r"\System32;" + os.environ["SystemRoot"])
    host = subprocess.Popen([str(exe)], cwd=exe.parent, env=env, creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        endpoint = f"http://127.0.0.1:{number}"

        def webview():
            assert host.poll() is None, f"Window exited with {host.returncode}"
            try:
                with urlopen(endpoint + "/json/list", timeout=0.5) as response:
                    return b"tauri.localhost" in response.read()
            except OSError:
                return False

        wait_for(webview, 35)
        browser = playwright.chromium.connect_over_cdp(endpoint)
        page = next(p for c in browser.contexts for p in c.pages if "tauri.localhost" in p.url)
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            expect(page.locator(".tv-hero")).to_be_visible(timeout=15000)
            assert page.evaluate("!!window.__TAURI_INTERNALS__")
            expect(page.get_by_text("本地演示", exact=True)).to_be_visible()
            child = sidecar(host)
            yield host, page, child
            assert not errors, errors
            child = sidecar(host)
            close_app(host)
            wait_for(lambda: not child.is_running())
            print("PASS normal window close and child cleanup", flush=True)
        except Exception:
            if not page.is_closed():
                page.screenshot(path=OUT / "failure.png")
                print(page.locator("body").inner_text()[:700], flush=True)
            raise
    finally:
        stop(host)


def sidecar(host):
    children = [p for p in psutil.Process(host.pid).children() if p.name().lower() == "travelverse-api.exe"]
    assert len(children) == 1, children
    child = children[0]
    listeners = [c.laddr for c in child.net_connections("tcp") if c.status == psutil.CONN_LISTEN]
    assert len(listeners) == 1 and listeners[0].ip == "127.0.0.1" and listeners[0].port > 0, listeners
    return child


def button(page, text):
    if text in ("我的行程", "我的收藏") and not page.locator(".tv-sidebar").is_visible():
        page.get_by_role("button", name="旅行快捷操作", exact=True).click()
        return page.get_by_role("dialog").get_by_role("button", name=text, exact=True)
    return page.get_by_role("button", name=text, exact=True).first


def search(page, text):
    field = page.get_by_role("searchbox", name="搜索目的地或景点")
    field.fill(text)
    field.press("Enter")
    expect(page.locator(".tv-search-results")).to_have_attribute("aria-busy", "false")


def plan(page, title, local=False):
    search(page, "清水寺")
    button(page, "查看京都攻略").click()
    if not local:
        button(page, "景点").click()
        button(page, "收藏清水寺").click()
        expect(button(page, "取消收藏清水寺")).to_be_visible()
    button(page, "用这条路线规划").click()
    page.get_by_label("行程名称").fill(title)
    page.get_by_label("总预算（元）").fill("3000.01")
    if local:
        page.get_by_label("保存位置").select_option("local")
    button(page, "保存行程").click()
    expect(page.get_by_role("heading", name=title)).to_be_visible()
    expect(page.locator(".workspace-budget")).to_contain_text("1,500")
    button(page, "下移清水寺").click()
    button(page, "保存路线").click()
    expect(page.get_by_text("路线已保存", exact=True)).to_be_visible()
    page.screenshot(path=OUT / ("local.png" if local else "route.png"))
    button(page, "预算").click()
    page.get_by_label("费用名称").fill("城际车票")
    page.get_by_label("费用金额", exact=False).fill("125.50")
    page.get_by_label("费用性质").select_option("actual")
    button(page, "保存费用").click()
    expect(page.get_by_text("费用已保存", exact=True)).to_be_visible()


def read_trip(page, name):
    button(page, "我的行程").click()
    page.locator(".tv-trip-list").get_by_role("button", name=name).click()
    expect(page.locator(".workspace-route-list h3")).to_have_text(["祇园白川", "清水寺"])
    button(page, "预算").click()
    expense = page.locator(".workspace-expense-list li").filter(has_text="城际车票")
    expect(expense).to_have_count(1)
    expect(expense).to_contain_text("125.50")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--installer", action="store_true", help="temporarily install and then uninstall the NSIS build")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(prefix="travelverse-pc-", ignore_cleanup_errors=True) as folder, sync_playwright() as playwright:
        temp = Path(folder)
        with package(temp, args.installer) as exe:
            with run_app(playwright, exe, temp) as (host, page, child):
                page.screenshot(path=OUT / "home.png")
                size = page.evaluate("({width: innerWidth, height: innerHeight, scale: devicePixelRatio})")
                print(f"PASS packaged WebView2 startup, {page.url}, size={size}, one loopback service", flush=True)
                plan(page, "本次京都旅行")
                page.reload()
                read_trip(page, "本次京都旅行")
                page.screenshot(path=OUT / "budget.png", full_page=True)
                button(page, "我的收藏").click()
                expect(button(page, "取消收藏清水寺")).to_be_visible()
                plan(page, "我的本机旅行", True)
                print("PASS guest trip, route, expense, reload, favorite, explicit local trip", flush=True)
                child.terminate()
                child.wait(timeout=5)
                search(page, "台北")
                expect(page.get_by_role("alert")).to_contain_text("本地旅行服务未连接")
                button(page, "重新启动服务").click()
                expect(page.locator(".tv-reconnect")).to_have_count(0)
                assert sidecar(host).pid != child.pid
                search(page, "台北")
                expect(button(page, "查看台北攻略")).to_be_visible()
                expect(page.locator(".tv-offline")).to_have_count(0)
                print("PASS recovery after interruption of this test's own service", flush=True)
            with run_app(playwright, exe, temp) as (_, page, _):
                read_trip(page, "我的本机旅行")
                button(page, "我的行程").click()
                expect(page.locator(".tv-trip-list")).not_to_contain_text("本次京都旅行")
                print("PASS local trip and budget survived restart, demo trip expired", flush=True)


if __name__ == "__main__":
    main()
