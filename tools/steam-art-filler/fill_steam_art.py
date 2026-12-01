"""Fill missing Steam library artwork from SteamGridDB, straight into the grid folder.

Only writes images for (app, type) pairs that have no custom image yet, so nothing
the user already picked is ever overwritten. Steam shows the new art after a restart.
Usage: python -I fill_steam_art.py <grid_dir> <librarycache_dir> <api_key> [--dry]
"""
import json, os, sys, time, urllib.request, urllib.error, urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed

GRID, LIBCACHE, KEY = sys.argv[1], sys.argv[2], sys.argv[3]
DRY = "--dry" in sys.argv
API = "https://www.steamgriddb.com/api/v2/"
UA = "steam-art-filler/1.0"

# Steam file name suffix per artwork type, and the SteamGridDB query for it (still images only)
TYPES = {
    "grid": ("p", "grids", {"dimensions": "600x900,342x482,660x930", "styles": "alternate,blurred,white_logo,material,no_logo"}),
    "hero": ("_hero", "heroes", {"styles": "alternate,blurred,material"}),
    "logo": ("_logo", "logos", {"styles": "official,white,black,custom", "mimes": "image/png,image/webp"}),
    "wide": ("", "grids", {"dimensions": "460x215,920x430", "styles": "alternate,blurred,white_logo,material,no_logo"}),
}
COMMON = {"types": "static", "nsfw": "any", "humor": "any", "epilepsy": "any", "mimes": "image/png,image/jpeg,image/webp"}
EXTS = (".png", ".jpg", ".jpeg", ".webp")


def has_art(appid, suffix):
    base = f"{appid}{suffix}"
    return any(os.path.exists(os.path.join(GRID, base + e)) for e in EXTS)


def api(path):
    req = urllib.request.Request(API + path, headers={"Authorization": f"Bearer {KEY}", "User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code == 429:
                time.sleep(5 * (attempt + 1)); continue
            if attempt == 3: raise
        except Exception:
            if attempt == 3: raise
        time.sleep(2 * (attempt + 1))
    return None


def download(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def process(appid):
    missing = {t: v for t, v in TYPES.items() if not has_art(appid, v[0])}
    if not missing:
        return appid, "complete", []
    g = api(f"games/steam/{appid}")
    if not g or not g.get("success"):
        return appid, "not on SteamGridDB", []
    gid = g["data"]["id"]
    done = []
    for t, (suffix, kind, extra) in missing.items():
        q = urllib.parse.urlencode({**COMMON, **extra})
        try:
            res = api(f"{kind}/game/{gid}?{q}")
        except Exception as e:
            print(f"   {appid} {t}: query failed ({e})", flush=True)
            continue
        items = (res or {}).get("data") or []
        for it in items[:3]:  # try the best few in case one fails to download
            try:
                data = download(it["url"])
            except Exception:
                continue
            if len(data) < 1000:
                continue
            ext = ".jpg" if it.get("mime") == "image/jpeg" else ".png"
            if not DRY:
                tmp = os.path.join(GRID, f".{appid}{suffix}.tmp")
                with open(tmp, "wb") as f:
                    f.write(data)
                os.replace(tmp, os.path.join(GRID, f"{appid}{suffix}{ext}"))
            done.append(t)
            break
    return appid, "ok", done


def main():
    ids = sorted({int(d) for d in os.listdir(LIBCACHE) if d.isdigit()})
    print(f"{len(ids)} apps in library cache; dry={DRY}", flush=True)
    counts = {"complete": 0, "not on SteamGridDB": 0, "ok": 0}
    added = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(process, a): a for a in ids}
        for i, f in enumerate(as_completed(futs), 1):
            try:
                appid, status, done = f.result()
            except Exception as e:
                print(f"[{i}/{len(ids)}] {futs[f]} ERROR {e}", flush=True)
                continue
            counts[status] = counts.get(status, 0) + 1
            added += len(done)
            if done:
                print(f"[{i}/{len(ids)}] {appid}: added {', '.join(done)}", flush=True)
            elif i % 25 == 0:
                print(f"[{i}/{len(ids)}] ...", flush=True)
    print(f"DONE. images added: {added}; apps already complete: {counts['complete']}; "
          f"not on SteamGridDB: {counts['not on SteamGridDB']}", flush=True)


if __name__ == "__main__":
    main()
