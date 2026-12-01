"""Fill missing artwork for non-Steam games (shortcuts) by searching SteamGridDB by name.
Usage: python -I fill_shortcuts.py <grid_dir> <shortcuts.vdf> <api_key>
"""
import os, re, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shortcuts as sc

GRID, VDF, KEY = sys.argv[1], sys.argv[2], sys.argv[3]
# reuse the download / query helpers from the main script
sys.argv = [sys.argv[0], GRID, ".", KEY]
import fill_steam_art as f


def clean(name):
    name = re.sub(r"\((program|ps1|ps2|ps3|[a-z0-9-]*default)\)", "", name, flags=re.I)
    return re.sub(r"\s+", " ", name).strip()


def main():
    items = [(a, n) for a, n, _ in sc.shortcuts(VDF) if a]
    print(f"{len(items)} non-Steam shortcuts", flush=True)
    for appid, name in items:
        missing = {t: v for t, v in f.TYPES.items() if not f.has_art(appid, v[0])}
        if not missing:
            print(f"{name}: already complete", flush=True)
            continue
        q = clean(name)
        res = f.api("search/autocomplete/" + urllib.parse.quote(q))
        hits = (res or {}).get("data") or []
        if not hits:
            print(f"{name}: not found on SteamGridDB", flush=True)
            continue
        gid, found = hits[0]["id"], hits[0]["name"]
        done = []
        for t, (suffix, kind, extra) in missing.items():
            qs = urllib.parse.urlencode({**f.COMMON, **extra})
            try:
                data = f.api(f"{kind}/game/{gid}?{qs}")
            except Exception as e:
                print(f"   {name} {t}: query failed ({e})", flush=True)
                continue
            for it in ((data or {}).get("data") or [])[:3]:
                try:
                    img = f.download(it["url"])
                except Exception:
                    continue
                if len(img) < 1000:
                    continue
                ext = ".jpg" if it.get("mime") == "image/jpeg" else ".png"
                tmp = os.path.join(GRID, f".{appid}{suffix}.tmp")
                with open(tmp, "wb") as fh:
                    fh.write(img)
                os.replace(tmp, os.path.join(GRID, f"{appid}{suffix}{ext}"))
                done.append(t)
                break
        print(f"{name} -> '{found}': added {', '.join(done) or 'nothing'}", flush=True)
    print("DONE", flush=True)


if __name__ == "__main__":
    main()
