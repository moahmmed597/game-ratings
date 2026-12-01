"""Give non-Steam games (shortcuts) an icon from SteamGridDB.

Steam shows a shortcut's icon from the "icon" field in userdata\\<id>\\config\\shortcuts.vdf.
For every shortcut whose icon is empty or points to a missing file, this downloads an icon,
saves it as grid\\<appid>_icon.<ext>, and writes that path into the field.
Run it while Steam is CLOSED (Steam rewrites shortcuts.vdf when it exits).
A backup of shortcuts.vdf is saved next to it first.
Usage: python -I fill_shortcut_icons.py <shortcuts.vdf> <grid_dir> <api_key>
"""
import os, re, shutil, struct, sys, time, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

VDF, GRID, KEY = sys.argv[1], sys.argv[2], sys.argv[3]
sys.argv = [sys.argv[0], GRID, ".", KEY]
import fill_steam_art as f   # reuse api() / download()


# ---- binary VDF that keeps every value's type, so we can write it back unchanged ----
def parse(b, i=0):
    items = []
    while i < len(b):
        t = b[i]; i += 1
        if t == 0x08:
            return items, i
        j = b.index(b"\x00", i); key = b[i:j]; i = j + 1
        if t == 0x00:
            val, i = parse(b, i)
        elif t == 0x01:
            j = b.index(b"\x00", i); val = b[i:j]; i = j + 1
        elif t == 0x02:
            val = b[i:i + 4]; i += 4
        else:
            raise ValueError(f"unknown type {t:#x} at {i}")
        items.append([t, key, val])
    return items, i


def dump(items):
    out = bytearray()
    for t, key, val in items:
        out.append(t); out += key + b"\x00"
        if t == 0x00:
            out += dump(val) + b"\x08"
        elif t == 0x01:
            out += val + b"\x00"
        else:
            out += val
    return bytes(out)


def field(entry, name):
    for it in entry:
        if it[1].decode("utf-8", "replace").lower() == name.lower():
            return it
    return None


def clean(name):
    name = re.sub(r"\((program|ps1|ps2|ps3|[a-z0-9-]*default)\)", "", name, flags=re.I)
    return re.sub(r"\s+", " ", name).strip()


def main():
    data = open(VDF, "rb").read()
    root, _ = parse(data)
    shortcuts = field(root, "shortcuts")[2]
    changed = 0
    for _, _, entry in shortcuts:
        aid = field(entry, "appid")
        name = field(entry, "AppName") or field(entry, "appname")
        icon = field(entry, "icon")
        if not aid or not name:
            continue
        appid = struct.unpack("<i", aid[2])[0] & 0xFFFFFFFF
        title = name[2].decode("utf-8", "replace")
        cur = icon[2].decode("utf-8", "replace").strip('"') if icon else ""
        if cur.lower().endswith(".ico") and os.path.exists(cur) and os.path.dirname(os.path.abspath(cur)).lower() == os.path.abspath(GRID).lower():
            # Steam's library doesn't draw .ico icons for shortcuts: convert ours to PNG
            png = os.path.splitext(cur)[0] + ".png"
            try:
                from PIL import Image
                with Image.open(cur) as im:
                    sizes = sorted(im.info.get("sizes") or [im.size], key=lambda s: s[0] * s[1])
                    im.size = sizes[-1]
                    im.load(); im.convert("RGBA").save(png)
                icon[2] = png.encode("utf-8"); os.remove(cur); changed += 1
                print(f"{title}: icon converted to PNG"); continue
            except Exception as e:
                print(f"{title}: could not convert icon ({e}), fetching a new one")
        elif cur and os.path.exists(cur) and os.path.getsize(cur) > 100:
            print(f"{title}: has an icon"); continue
        res = f.api("search/autocomplete/" + urllib.parse.quote(clean(title)))
        hits = (res or {}).get("data") or []
        if not hits:
            print(f"{title}: not on SteamGridDB"); continue
        icons = (f.api(f"icons/game/{hits[0]['id']}?types=static&nsfw=any&humor=any&epilepsy=any&mimes=image/png") or {}).get("data") or []
        saved = None
        for it in icons[:4]:
            try:
                img = f.download(it["url"])
            except Exception:
                continue
            if len(img) < 200:
                continue
            ext = ".ico" if it.get("mime") == "image/vnd.microsoft.icon" else ".png"
            path = os.path.join(GRID, f"{appid}_icon{ext}")
            with open(path, "wb") as fh:
                fh.write(img)
            saved = path
            break
        if not saved:
            print(f"{title}: no icon found"); continue
        if icon:
            icon[2] = saved.encode("utf-8")
        else:
            entry.append([0x01, b"icon", saved.encode("utf-8")])
        changed += 1
        print(f"{title} -> '{hits[0]['name']}': icon set")
    if changed:
        backup = VDF + time.strftime(".backup-%Y%m%d-%H%M%S")
        shutil.copy2(VDF, backup)
        open(VDF, "wb").write(dump(root) + b"\x08")
        print(f"DONE: {changed} icons set (backup: {backup})")
    else:
        print("DONE: nothing to change")


if __name__ == "__main__":
    main()
