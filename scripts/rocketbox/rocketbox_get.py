"""Download six Microsoft Rocketbox avatars (MIT) and the animations the street uses."""
import json
import os
import urllib.parse
import urllib.request

S = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(S, "..", "..", "assets-src", "rocketbox")
RAW = "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/"
UA = {"User-Agent": "portfolio-asset-fetch"}

tree = json.load(open(f"{S}/rocketbox_tree.json"))["tree"]
PICK = ["Male_Adult_04", "Male_Adult_05", "Male_Adult_08", "Male_Adult_15", "Male_Adult_17", "Female_Adult_06", "Female_Adult_10", "Female_Adult_11", "Female_Adult_16"]
ANIMS = {
    "m_walk": "all_animations_max_motextr_xy/m_walk_neutral.max.fbx",
    "m_idle": "all_animations_max_motextr_static/m_idle_neutral_01.max.fbx",
    "m_wave": "all_animations_max_motextr_static/m_wave_01.max.fbx",
    "m_sit": "all_animations_max_motextr_static/m_sit_chair_idle_neutral_01.max.fbx",
    "m_phone": "all_animations_max_motextr_static/m_cell_phone_talk_01.max.fbx",
    "m_umbrella": "all_animations_max_motextr_static/m_umbrella_idle_01.max.fbx",
    "m_drink": "all_animations_max_motextr_static/m_drink_drinking.max.fbx",
    "m_talk": "all_animations_max_motextr_static/m_gestic_talk_neutral_01.max.fbx",
    "m_work": "all_animations_max_motextr_static/m_work_mid.max.fbx",
    "m_worktable": "all_animations_max_motextr_static/m_work_table.max.fbx",
    "f_walk": "all_animations_max_motextr_xy/f_walk_neutral.max.fbx",
    "f_idle": "all_animations_max_motextr_static/f_idle_neutral_01.max.fbx",
    "f_wave": "all_animations_max_motextr_static/f_wave_01.max.fbx",
    "f_sit": "all_animations_max_motextr_static/f_sit_chair_idle_neutral_01.max.fbx",
    "f_umbrella": "all_animations_max_motextr_static/f_umbrella_idle_01.max.fbx",
    "m_clap": "all_animations_max_motextr_static/m_claphands_01.max.fbx",
    "m_deny": "all_animations_max_motextr_static/m_gestic_listen_deny_01.max.fbx",
    "m_sad": "all_animations_max_motextr_static/m_gestic_talk_sad_01.max.fbx",
    "m_crouch": "all_animations_max_motextr_static/m_crouch_idle.max.fbx",
    "m_laugh": "all_animations_max_motextr_static/m_gestic_laugh_low.max.fbx",
    "f_clap": "all_animations_max_motextr_static/f_claphands_01.max.fbx",
    "f_angry": "all_animations_max_motextr_static/f_gestic_talk_angry_01.max.fbx",
    "f_talk": "all_animations_max_motextr_static/f_gestic_talk_neutral_01.max.fbx",
    "f_cry": "all_animations_max_motextr_static/f_idle_touch_face_01.max.fbx",
    "f_laugh": "all_animations_max_motextr_static/f_gestic_laugh_low.max.fbx",
    # A jog, for running to shelter when it rains.
    "m_run": "all_animations_max_motextr_xy/m_run_slow_01.max.fbx",
    "f_run": "all_animations_max_motextr_xy/f_run_slow_01.max.fbx",
}
# Children: a boy and a girl.
KIDS = ["Male_Child_01", "Female_Child_01"]


def fetch(path, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest):
        return os.path.getsize(dest)
    url = RAW + urllib.parse.quote(path)
    data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300).read()
    with open(dest, "wb") as f:
        f.write(data)
    return len(data)


total = 0
for a in PICK:
    for e in tree:
        p = e["path"]
        if e["type"] != "blob" or not p.startswith(f"Assets/Avatars/Adults/{a}/"):
            continue
        if p.endswith(f"{a}.fbx") or ("Textures/" in p and "_color" in p):
            total += fetch(p, f"{OUT}/{a}/{p.rsplit('/', 1)[1]}")
    print("avatar", a, flush=True)
for a in KIDS:
    for e in tree:
        p = e["path"]
        if e["type"] != "blob" or not p.startswith(f"Assets/Avatars/Children/{a}/"):
            continue
        if p.endswith(f"{a}.fbx") or ("Textures/" in p and "_color" in p):
            total += fetch(p, f"{OUT}/{a}/{p.rsplit('/', 1)[1]}")
    print("avatar", a, flush=True)
for name, rel in ANIMS.items():
    total += fetch("Assets/Animations/" + rel, f"{OUT}/anims/{name}.fbx")
    print("anim", name, flush=True)
total += fetch("LICENSE.md", f"{OUT}/LICENSE.md")
print(f"done: {total / 1e6:.1f} MB")
