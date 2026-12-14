#!/usr/bin/env python3
"""Generate FountHW brand icons and splash screens without external tools.

Run from the repository root: python3 scripts/generate-icons.py
"""
import struct
import zlib
from pathlib import Path

PAPER = (250, 246, 236)
TERRACOTTA = (189, 91, 55)
CREAM = (255, 248, 239)
INK = (20, 51, 46)
MASTER = 1024

STEM = (0.335, 0.255, 0.445, 0.765)
TOP = (0.335, 0.255, 0.690, 0.365)
MID = (0.335, 0.435, 0.625, 0.535)


def in_rect(x, y, box):
    x0, y0, x1, y1 = box
    return x0 <= x <= x1 and y0 <= y <= y1


def inside_rounded(x, y, n, radius):
    cx = min(max(x, radius), n - radius)
    cy = min(max(y, radius), n - radius)
    dx, dy = x - cx, y - cy
    return dx * dx + dy * dy <= radius * radius


def master_full():
    """Terracotta rounded square with a cream F."""
    n = MASTER
    radius = 0.225 * n
    out = bytearray(n * n * 4)
    for y in range(n):
        yn = y / n
        row = y * n * 4
        for x in range(n):
            if not inside_rounded(x, y, n, radius):
                continue
            xn = x / n
            letter = in_rect(xn, yn, STEM) or in_rect(xn, yn, TOP) or in_rect(xn, yn, MID)
            colour = CREAM if letter else TERRACOTTA
            i = row + x * 4
            out[i:i + 4] = bytes((*colour, 255))
    return out


def master_foreground():
    """Transparent canvas with a cream F inside the adaptive-icon safe zone."""
    n = MASTER
    out = bytearray(n * n * 4)
    # Shrink the letter to occupy roughly the central 44% of the canvas.
    scale = 0.62
    ox, oy = 0.19, 0.19
    for y in range(n):
        yn = y / n
        row = y * n * 4
        for x in range(n):
            xn = x / n
            lx = (xn - ox) / scale
            ly = (yn - oy) / scale
            if not (0 <= lx <= 1 and 0 <= ly <= 1):
                continue
            if in_rect(lx, ly, STEM) or in_rect(lx, ly, TOP) or in_rect(lx, ly, MID):
                i = row + x * 4
                out[i:i + 4] = bytes((*CREAM, 255))
    return out


def master_maskable():
    """Full-bleed terracotta square with the letter inside the safe zone."""
    n = MASTER
    out = bytearray(n * n * 4)
    scale = 0.62
    ox, oy = 0.19, 0.19
    for y in range(n):
        yn = y / n
        row = y * n * 4
        for x in range(n):
            xn = x / n
            lx = (xn - ox) / scale
            ly = (yn - oy) / scale
            letter = (
                0 <= lx <= 1
                and 0 <= ly <= 1
                and (in_rect(lx, ly, STEM) or in_rect(lx, ly, TOP) or in_rect(lx, ly, MID))
            )
            colour = CREAM if letter else TERRACOTTA
            i = row + x * 4
            out[i:i + 4] = bytes((*colour, 255))
    return out


def scale_rgba(src, src_size, dst_size):
    if src_size == dst_size:
        return bytes(src)
    step = src_size / dst_size
    out = bytearray()
    for y in range(dst_size):
        sy0 = int(y * step)
        sy1 = max(sy0 + 1, int((y + 1) * step))
        for x in range(dst_size):
            sx0 = int(x * step)
            sx1 = max(sx0 + 1, int((x + 1) * step))
            tr = tg = tb = ta = 0
            count = 0
            for sy in range(sy0, sy1):
                row = sy * src_size * 4
                for sx in range(sx0, sx1):
                    i = row + sx * 4
                    a = src[i + 3]
                    tr += src[i] * a
                    tg += src[i + 1] * a
                    tb += src[i + 2] * a
                    ta += a
                    count += 1
            if ta == 0:
                out += b"\x00\x00\x00\x00"
            else:
                out += bytes((tr // ta, tg // ta, tb // ta, round(ta / count)))
    return bytes(out)


def png(width, height, rgba):
    def chunk(tag, data):
        payload = struct.pack(">I", len(data)) + tag + data
        return payload + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(
        b"\x00" + rgba[y * width * 4:(y + 1) * width * 4] for y in range(height)
    )
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def splash(width, height, icon_rgba, icon_size):
    """Paper background with the rounded app mark centred."""
    icon = scale_rgba(icon_rgba, MASTER, icon_size)
    x0 = (width - icon_size) // 2
    y0 = (height - icon_size) // 2
    out = bytearray()
    bg = bytes((*PAPER, 255))
    for y in range(height):
        row = bytearray(bg * width)
        if y0 <= y < y0 + icon_size:
            for x in range(width):
                if x0 <= x < x0 + icon_size:
                    i = ((y - y0) * icon_size + (x - x0)) * 4
                    a = icon[i + 3]
                    if a == 0:
                        continue
                    j = x * 4
                    inv = 255 - a
                    row[j] = (icon[i] * a + PAPER[0] * inv) // 255
                    row[j + 1] = (icon[i + 1] * a + PAPER[1] * inv) // 255
                    row[j + 2] = (icon[i + 2] * a + PAPER[2] * inv) // 255
        out += row
    return bytes(out)


def main():
    root = Path(__file__).resolve().parent.parent
    full = master_full()
    foreground = master_foreground()
    maskable = master_maskable()

    build = root / "build"
    build.mkdir(exist_ok=True)

    sizes = [512, 256, 128, 64, 48, 32, 16]
    images = {s: png(s, s, scale_rgba(full, MASTER, s)) for s in sizes}
    (build / "icon.png").write_bytes(images[512])

    ico_sizes = [256, 128, 64, 48, 32, 16]
    header = struct.pack("<HHH", 0, 1, len(ico_sizes))
    directory = b""
    body = b""
    offset = 6 + 16 * len(ico_sizes)
    for size in ico_sizes:
        data = images[size]
        dim = 0 if size == 256 else size
        directory += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset)
        body += data
        offset += len(data)
    (build / "icon.ico").write_bytes(header + directory + body)

    public_icons = root / "public" / "icons"
    public_icons.mkdir(parents=True, exist_ok=True)
    (public_icons / "icon-192.png").write_bytes(png(192, 192, scale_rgba(full, MASTER, 192)))
    (public_icons / "icon-512.png").write_bytes(images[512])
    (public_icons / "apple-touch-icon.png").write_bytes(png(180, 180, scale_rgba(full, MASTER, 180)))
    (public_icons / "maskable-512.png").write_bytes(png(512, 512, scale_rgba(maskable, MASTER, 512)))
    (public_icons / "favicon.svg").write_text(
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#bd5b37"/>
  <path d="M22 17h22v7H29v8h13v7H29v10h-7z" fill="#fff8ef"/>
</svg>
""",
        encoding="utf-8",
    )

    res = root / "android" / "app" / "src" / "main" / "res"
    if res.exists():
        mipmaps = {
            "mdpi": (48, 108),
            "hdpi": (72, 162),
            "xhdpi": (96, 216),
            "xxhdpi": (144, 324),
            "xxxhdpi": (192, 432),
        }
        for density, (legacy, adaptive) in mipmaps.items():
            folder = res / f"mipmap-{density}"
            folder.mkdir(parents=True, exist_ok=True)
            legacy_png = png(legacy, legacy, scale_rgba(full, MASTER, legacy))
            (folder / "ic_launcher.png").write_bytes(legacy_png)
            (folder / "ic_launcher_round.png").write_bytes(legacy_png)
            (folder / "ic_launcher_foreground.png").write_bytes(
                png(adaptive, adaptive, scale_rgba(foreground, MASTER, adaptive))
            )

        splashes = {
            "drawable": (480, 800),
            "drawable-port-mdpi": (320, 480),
            "drawable-port-hdpi": (480, 800),
            "drawable-port-xhdpi": (720, 1280),
            "drawable-port-xxhdpi": (960, 1600),
            "drawable-port-xxxhdpi": (1280, 1920),
            "drawable-land-mdpi": (480, 320),
            "drawable-land-hdpi": (800, 480),
            "drawable-land-xhdpi": (1280, 720),
            "drawable-land-xxhdpi": (1600, 960),
            "drawable-land-xxxhdpi": (1920, 1280),
        }
        for folder_name, (width, height) in splashes.items():
            folder = res / folder_name
            folder.mkdir(parents=True, exist_ok=True)
            icon_size = max(64, int(min(width, height) * 0.26))
            (folder / "splash.png").write_bytes(
                png(width, height, splash(width, height, full, icon_size))
            )

    print("Generated icons, web manifest images, Android mipmaps and splash screens.")


if __name__ == "__main__":
    main()
