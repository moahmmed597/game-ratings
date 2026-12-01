"""Give emulator shortcuts (PCSX2, RPCS3, DuckStation, Switch emulators ...) the artwork of the
CONSOLE they emulate (cover, wide cover, background, logo, icon) from SteamGridDB.

The emulator is recognised from the shortcut's name or exe (pcsx2 / "PS2" -> Sony PlayStation 2 ...).
Images already there are moved to grid\\_emulator_backup\\ first, so nothing is lost.
Steam shows the new art after a restart.
Usage: python -I fill_emulator_art.py <shortcuts.vdf> <grid_dir> <api_key> [--dry]
"""
import os, re, shutil, struct, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

VDF, GRID, KEY = sys.argv[1], sys.argv[2], sys.argv[3]
DRY = "--dry" in sys.argv
sys.argv = [sys.argv[0], GRID, ".", KEY]
import fill_steam_art as f                        # api(), download(), TYPES, COMMON
from fill_shortcut_icons import parse, field      # binary shortcuts.vdf reader

# emulator / console words -> the console's name on SteamGridDB
CONSOLES = [   # (emulator names, console words, console on SteamGridDB)
    (r"pcsx2", r"ps2|playstation ?2", "Sony PlayStation 2"),
    (r"rpcs3", r"ps3|playstation ?3", "Sony PlayStation 3"),
    (r"shadps4", r"ps4|playstation ?4", "Sony PlayStation 4"),
    (r"duckstation|epsxe|pcsx-?r", r"ps1|psx|playstation ?1?", "Sony PlayStation"),
    (r"ppsspp", r"psp", "Sony PSP (PlayStation Portable)"),
    (r"vita3k", r"ps ?vita|vita", "Sony PSVita (PlayStation Vita)"),
    (r"sudachi|yuzu|ryujinx|suyu|citron", r"switch|nintendo switch", "Nintendo Switch"),
    (r"cemu", r"wii ?u", "Nintendo Wii U"),
    (r"dolphin", r"gamecube|gc", "Nintendo GameCube"),
    (r"citra|azahar|lime3ds", r"3ds", "Nintendo 3DS"),
    (r"melonds|desmume", r"nds|ds", "Nintendo DS"),
    (r"xenia", r"xbox ?360", "Microsoft Xbox 360"),
    (r"xemu|cxbx", r"xbox", "Microsoft Xbox"),
]
ICON = ("_icon", "icons", {"mimes": "image/png"})


def console_for(name, exe):
    """Emulator names count anywhere in the name (not the exe: games launch through the emulator); console words only when the whole
    shortcut name is just that console, e.g. "PS2" or "PS2 (emulator)" - never a game title."""
    t, x = name.lower(), os.path.basename(exe).lower()
    bare = re.sub(r"\(.*?\)|emulator|emu", "", t).strip(" -_")
    for emu, words, console in CONSOLES:
        if re.search(emu, t) or re.fullmatch(f"(?:{words})", bare):
            return console
    return None


def sgdb_id(console):
    hits = (f.api("search/autocomplete/" + urllib.parse.quote(console)) or {}).get("data") or []
    for h in hits:
        if h["name"].lower() == console.lower():
            return h["id"]
    return hits[0]["id"] if hits else None


def best(kind, gid, extra):
    q = urllib.parse.urlencode({**f.COMMON, **extra})
    for it in ((f.api(f"{kind}/game/{gid}?{q}") or {}).get("data") or [])[:4]:
        try:
            data = f.download(it["url"])
        except Exception:
            continue
        if len(data) > 1000:
            return data, (".jpg" if it.get("mime") == "image/jpeg" else ".png")
    return None, None


def main():
    root, _ = parse(open(VDF, "rb").read())
    backup = os.path.join(GRID, "_emulator_backup")
    for _, _, entry in field(root, "shortcuts")[2]:
        aid, name = field(entry, "appid"), field(entry, "AppName")
        if not aid or not name:
            continue
        appid = struct.unpack("<i", aid[2])[0] & 0xFFFFFFFF
        title = name[2].decode("utf-8", "replace")
        exe = (field(entry, "Exe") or [0, 0, b""])[2].decode("utf-8", "replace").strip('"')
        console = console_for(title, exe)
        if not console:
            continue
        gid = sgdb_id(console)
        if not gid:
            print(f"{title}: {console} not on SteamGridDB"); continue
        got = []
        kinds = [(t, *f.TYPES[t]) for t in ("grid", "wide", "hero", "logo")] + [("icon", *ICON)]
        for t, suffix, kind, extra in kinds:
            data, ext = best(kind, gid, extra)
            if not data:
                continue
            got.append(t)
            if DRY:
                continue
            os.makedirs(backup, exist_ok=True)
            for e in f.EXTS:
                old = os.path.join(GRID, f"{appid}{suffix}{e}")
                if os.path.exists(old):
                    shutil.move(old, os.path.join(backup, os.path.basename(old)))
            if t == "icon":
                ext = ".png"   # the shortcut's icon field points at <appid>_icon.png
            with open(os.path.join(GRID, f"{appid}{suffix}{ext}"), "wb") as fh:
                fh.write(data)
        print(f"{title} -> {console}: {', '.join(got) or 'nothing found'}", flush=True)


if __name__ == "__main__":
    main()
