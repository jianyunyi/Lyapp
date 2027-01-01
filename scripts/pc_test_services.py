"""Isolated loopback services for desktop and web acceptance tests."""
import socket
import subprocess
import time
from urllib.request import urlopen


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


def start(stack, command, cwd, env, health, logs):
    with logs.open("wb") as log:
        process = subprocess.Popen(
            command, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    stack.callback(stop, process)
    for _ in range(100):
        if process.poll() is not None:
            break
        try:
            with urlopen(health, timeout=0.5) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f"Failed to start {command[0]}\n{logs.read_text(encoding='utf-8', errors='replace')}")
