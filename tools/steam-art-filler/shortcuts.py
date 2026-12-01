"""Read Steam's binary shortcuts.vdf (non-Steam games) -> list of (appid, name, exe)."""
import struct, sys


def _read_cstr(b, i):
    j = b.index(b"\x00", i)
    return b[i:j].decode("utf-8", "replace"), j + 1


def parse(b, i=0):
    out = {}
    while i < len(b):
        t = b[i]; i += 1
        if t == 0x08:          # end of map
            return out, i
        key, i = _read_cstr(b, i)
        if t == 0x00:          # nested map
            val, i = parse(b, i)
        elif t == 0x01:        # string
            val, i = _read_cstr(b, i)
        elif t == 0x02:        # int32
            val = struct.unpack_from("<i", b, i)[0]; i += 4
        else:
            raise ValueError(f"unknown type {t} at {i}")
        out[key] = val
    return out, i


def shortcuts(path):
    data = open(path, "rb").read()
    root, _ = parse(data)
    items = []
    for _, sc in (root.get("shortcuts") or {}).items():
        appid = sc.get("appid") or sc.get("AppId") or 0
        appid &= 0xFFFFFFFF    # Steam names grid files with the unsigned value
        name = sc.get("AppName") or sc.get("appname") or ""
        exe = sc.get("Exe") or sc.get("exe") or ""
        items.append((appid, name, exe))
    return items


if __name__ == "__main__":
    for a, n, e in shortcuts(sys.argv[1]):
        print(a, "|", n, "|", e[-60:])
