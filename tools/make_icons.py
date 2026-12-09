#!/usr/bin/env python3
"""Generate Timber's app icons (PNG, .icns, .ico) from a 16x16 pixel-art tree.

Standard library only. Run from anywhere:  python3 tools/make_icons.py
"""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"

ART = [
    "..ssssssssssss..",
    ".ssssssssGGGGsss",
    "sssssGGGGggggGGs",
    "sssGGggggLLgggGs",
    "ssGggLLggLLLggGs",
    "ssGgLLLgggggggGs",
    "ssGggggggggggGGs",
    "ssGGgggggggggGss",
    "sssGGggggggGGsss",
    "sssssGGtTGGsssss",
    "sssssssttTssssss",
    "rrrsssstTTssssss",
    "rRRrsssttTssssss",
    "gwwhhhhttTThhhhh",
    "hhhhhhhhhhhhhhhh",
    ".hhhhhhhhhhhhhh.",
]
PAL = {
    ".": None,
    "s": (143, 211, 255, 255),   # sky
    "G": (46, 125, 64, 255),     # canopy dark
    "g": (86, 176, 82, 255),     # canopy
    "L": (160, 222, 110, 255),   # canopy light
    "t": (122, 78, 44, 255),     # trunk
    "T": (86, 52, 30, 255),      # trunk shade
    "h": (92, 168, 70, 255),     # grass
    "r": (214, 84, 70, 255),     # little roof
    "R": (170, 60, 52, 255),
    "w": (236, 200, 140, 255),   # wall
}


def render(size: int) -> bytes:
    n = len(ART)
    cell = max(1, int(size * 0.875) // n) if size >= 64 else max(1, size // n)
    off = (size - cell * n) // 2
    rows = []
    for y in range(size):
        row = bytearray([0])  # PNG filter byte
        for x in range(size):
            cx, cy = (x - off) // cell, (y - off) // cell
            px = None
            if 0 <= cx < n and 0 <= cy < n and x >= off and y >= off:
                px = PAL[ART[cy][cx]]
            row += bytes(px or (0, 0, 0, 0))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def icns(entries) -> bytes:
    body = b"".join(tag + struct.pack(">I", len(png) + 8) + png for tag, png in entries)
    return b"icns" + struct.pack(">I", len(body) + 8) + body


def ico(pngs) -> bytes:
    head = struct.pack("<HHH", 0, 1, len(pngs))
    offset = 6 + 16 * len(pngs)
    dirs, data = b"", b""
    for size, png in pngs:
        s = 0 if size >= 256 else size
        dirs += struct.pack("<BBBBHHII", s, s, 0, 0, 1, 32, len(png), offset + len(data))
        data += png
    return head + dirs + data


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sizes = {s: render(s) for s in (16, 32, 64, 128, 256, 512, 1024)}
    (OUT / "32x32.png").write_bytes(sizes[32])
    (OUT / "128x128.png").write_bytes(sizes[128])
    (OUT / "128x128@2x.png").write_bytes(sizes[256])
    (OUT / "icon.png").write_bytes(sizes[512])
    (OUT / "icon.icns").write_bytes(icns([
        (b"icp4", sizes[16]), (b"icp5", sizes[32]), (b"icp6", sizes[64]),
        (b"ic07", sizes[128]), (b"ic08", sizes[256]), (b"ic09", sizes[512]), (b"ic10", sizes[1024]),
    ]))
    (OUT / "icon.ico").write_bytes(ico([(16, sizes[16]), (32, sizes[32]), (64, sizes[64]), (256, sizes[256])]))
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
