"""Drive viewer/convert.html in headless Chrome: inspect or convert Rocketbox avatars and animations.

    python rb_convert.py inspect Male_Adult_15
    python rb_convert.py all
    python rb_convert.py anims    (animations only)
    python rb_convert.py avatars Female_Adult_10 ...    (just these avatars)
"""
import base64
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

import websocket

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets-src", "rocketbox", "glb")
AVATARS = ["Male_Adult_04", "Male_Adult_05", "Male_Adult_08", "Male_Adult_15", "Male_Adult_17", "Female_Adult_06", "Female_Adult_10", "Female_Adult_11", "Female_Adult_16"]

profile = tempfile.mkdtemp(prefix="cdp-game-rb-")
s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={port}", f"--user-data-dir={profile}", "--no-first-run",
                         "--use-angle=d3d11", "--enable-gpu", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")); break
        except OSError:
            time.sleep(0.2)
    ws = websocket.create_connection(next(t for t in tabs if t["type"] == "page")["webSocketDebuggerUrl"], timeout=600, max_size=None)
    n = 0

    def call(method, **params):
        global n
        n += 1
        ws.send(json.dumps({"id": n, "method": method, "params": params}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == n:
                return msg.get("result", {})

    def js(expr):
        r = call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
        if "exceptionDetails" in r:
            raise RuntimeError(json.dumps(r["exceptionDetails"])[:2000])
        return r["result"].get("value")

    call("Runtime.enable")
    call("Page.navigate", url="http://localhost:4322/convert.html")
    for _ in range(100):
        if js("document.title") == "ready":
            break
        time.sleep(0.2)
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) < 2 or sys.argv[1] not in ("inspect", "all", "anims", "avatars"):
        sys.exit(__doc__)
    if sys.argv[1] == "inspect":
        a = sys.argv[2]
        print(json.dumps(js(f"inspectAvatar({json.dumps(a)}, {json.dumps(a + '.fbx')})"), indent=1)[:6000])
    else:
        for a in AVATARS if sys.argv[1] == "all" else sys.argv[2:] if sys.argv[1] == "avatars" else []:
            data = base64.b64decode(js(f"convertAvatar({json.dumps(a)}, {json.dumps(a + '.fbx')})"))
            open(f"{OUT}/{a}.glb", "wb").write(data)
            print(a, len(data) // 1024, "KB", flush=True)
        for sex, avatar, names in [] if sys.argv[1] == "avatars" else [("m", "Male_Adult_15", ["walk", "idle", "wave", "sit", "phone", "umbrella", "drink", "talk", "work", "worktable", "clap", "deny", "sad", "crouch", "laugh", "run"]), ("f", "Female_Adult_06", ["walk", "idle", "wave", "sit", "umbrella", "clap", "angry", "talk", "cry", "laugh", "run"])]:
            anims = [[nm, f"/rb/anims/{sex}_{nm}.fbx"] for nm in names]
            r = js(f"convertAnims({json.dumps(avatar)}, {json.dumps(avatar + '.fbx')}, {json.dumps(anims)})")
            data = base64.b64decode(r["glb"])
            open(f"{OUT}/anims-{sex}.glb", "wb").write(data)
            print("anims", sex, len(data) // 1024, "KB", r["durations"], r["report"], flush=True)
finally:
    subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
    sweep = "Get-CimInstance Win32_Process -Filter \"Name = 'chrome.exe'\" | Where-Object { $_.CommandLine -like '*" + os.path.basename(profile) + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
    subprocess.run(["powershell", "-NoProfile", "-Command", sweep], capture_output=True)
