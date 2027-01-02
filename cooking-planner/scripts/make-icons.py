#!/usr/bin/env python3
"""Write simple PNG icons without third-party libraries."""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    def pixel(x: int, y: int) -> bytes:
        nx = (x + 0.5) / size
        ny = (y + 0.5) / size
        # rounded-square background
        r = 0.18
        dx = min(nx, 1 - nx)
        dy = min(ny, 1 - ny)
        inside = dx >= r or dy >= r or (dx - r) ** 2 + (dy - r) ** 2 <= r ** 2
        if not inside:
            return bytes((0, 0, 0, 0))
        cx, cy, rad = 0.50, 0.54, 0.26
        d = ((nx - cx) ** 2 + (ny - cy) ** 2) ** 0.5
        if 0.42 < nx < 0.58 and 0.12 < ny < 0.30:
            return bytes((143, 191, 159, 255))
        if d < rad * 0.62:
            return bytes((246, 241, 232, 255))
        if d < rad:
            return bytes((231, 196, 138, 255))
        return bytes((27, 36, 32, 255))

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixel(x, y))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    write_png(ROOT / "icon-192.png", 192)
    write_png(ROOT / "icon-512.png", 512)
    write_png(ROOT / "apple-touch-icon.png", 180)


if __name__ == "__main__":
    main()
