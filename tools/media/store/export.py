#!/usr/bin/env python3
"""build/ -> out/: each store's folder, exact pixel size, RGB with no alpha.

JPEG for the App Stores and Google Play (they take it, at a fifth of the size); PNG for the Microsoft Store, which asks for it.
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD, OUT = os.path.join(HERE, "build"), os.path.join(HERE, "out")

# target -> (folder or file in out/, size, format, how many are uploaded; alternates/ holds the spares)
PLAN = {
    "ios-69": ("app-store/iphone-6.9", (1320, 2868), "jpg", 10),
    "ios-65": ("app-store/iphone-6.5", (1284, 2778), "jpg", 10),
    "mac": ("mac-app-store", (2880, 1800), "jpg", 10),
    "play": ("google-play/phone", (1080, 1920), "jpg", 8),
    "play-feature": ("google-play", (1024, 500), "jpg", 1),
    "windows": ("windows/screenshots", (3840, 2160), "png", 10),
    "ms-box": ("windows", (2160, 2160), "png", 1),
    "ms-poster": ("windows", (1440, 2160), "png", 1),
    "ms-hero": ("windows", (3840, 2160), "png", 1),
}


def save(im, path, fmt):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if fmt == "jpg":
        im.save(path, quality=92, subsampling=0, optimize=True)
    else:
        im.save(path, optimize=True)


def main():
    bad, made = [], []
    for target, (folder, size, fmt, count) in PLAN.items():
        src = os.path.join(BUILD, target)
        names = sorted(
            os.path.relpath(os.path.join(root, n), src) for root, _, files in os.walk(src) for n in files if n.endswith(".png")
        )
        built = sum(os.sep not in n for n in names)
        if built != count:
            bad.append(f"{target}: {built} of {count} built")
        for n in names:
            path = os.path.join(src, n)
            with Image.open(path) as im:
                if im.size != size:
                    bad.append(f"{target}/{n}: {im.size}, wants {size}")
            made.append((path, os.path.join(OUT, folder, f"{n[:-4]}.{fmt}"), fmt))
    if bad:
        sys.exit("\n".join(bad))
    # So a renamed shot leaves no old file behind: only this script's own kind of file, in its own folders.
    for folder, _, fmt, _ in PLAN.values():
        for d in (os.path.join(OUT, folder), os.path.join(OUT, folder, "alternates")):
            for n in os.listdir(d) if os.path.isdir(d) else []:
                if n.endswith(f".{fmt}"):
                    os.remove(os.path.join(d, n))
    for path, out, fmt in made:
        save(Image.open(path).convert("RGB"), out, fmt)
    tile = Image.open(os.path.join(HERE, "assets", "app-icon.png")).convert("RGB")
    save(tile.resize((300, 300), Image.LANCZOS), os.path.join(OUT, "windows", "tile-300.png"), "png")
    for root, _, files in sorted(os.walk(OUT)):
        if files:
            mb = sum(os.path.getsize(os.path.join(root, f)) for f in files) / 1e6
            print(f"{os.path.relpath(root, HERE):32} {len(files):2} files {mb:6.1f} MB")


if __name__ == "__main__":
    main()
