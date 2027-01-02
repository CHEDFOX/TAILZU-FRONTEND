#!/usr/bin/env python3
"""One high-contrast cinema grade for every photograph, so ten different pictures read as one film.

    python3 grade.py            # fetches the pictures shots.mjs names (Pexels), grades them -> graded/
"""
import json, os, re, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, "photos"), os.path.join(HERE, "graded")
URL = "https://images.pexels.com/photos/{0}/pexels-photo-{0}.jpeg?auto=compress&cs=tinysrgb&h=2880"

# Per picture: exposure (stops), black point, white point, saturation. Anything not listed takes DEFAULT.
DEFAULT = dict(ev=0.0, black=0.035, white=0.965, sat=1.0)
TUNE = {
    "40492941": dict(ev=0.10, black=0.05, sat=1.08),
    "6415573": dict(ev=-0.05, black=0.05),
    "19807727": dict(ev=-0.10, black=0.07, sat=1.05),
    "5496463": dict(ev=0.15, black=0.03),
    "1192036": dict(ev=-0.15, black=0.08),
    "36197941": dict(ev=-0.25, black=0.10, white=0.94),
    "6950122": dict(ev=-0.35, black=0.10, sat=0.9),
    "40059814": dict(ev=-0.05, black=0.05),
    "8283485": dict(ev=0.05, black=0.04),
    "35626454": dict(ev=0.20, black=0.03),
    "17361249": dict(ev=0.05, black=0.05),
    "8037008": dict(ev=0.35, black=0.02),
    "11208032": dict(ev=0.15, black=0.04),
    "30862315": dict(ev=0.0, black=0.05),
    "4894418": dict(ev=0.45, black=0.015),
    "6071653": dict(ev=0.45, black=0.02),
    "11783256": dict(ev=0.15, black=0.04),
}


def grade(a, ev, black, white, sat):
    a = np.clip(a * (2.0 ** ev), 0, 1)
    a = np.clip((a - black) / (white - black), 0, 1)
    # Filmic S-curve: firmer blacks, brighter highlights, midtones held.
    s = a * a * (3 - 2 * a)
    a = a * 0.45 + s * 0.55
    lum = (a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[..., None]
    a = np.clip(lum + (a - lum) * sat, 0, 1)
    # Split tone: shadows a breath toward teal-black, highlights toward warm white.
    sh = np.clip(1 - lum * 2.2, 0, 1)
    hi = np.clip((lum - 0.55) * 2.2, 0, 1)
    a = a + sh * np.array([-0.012, 0.004, 0.016], dtype=np.float32)
    a = a + hi * np.array([0.020, 0.006, -0.018], dtype=np.float32)
    return np.clip(a, 0, 1)


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(SRC, exist_ok=True)
    sizes = {}
    for key in sorted(set(re.findall(r'file: "(\d+)"', open(os.path.join(HERE, "shots.mjs")).read()))):
        f = os.path.join(SRC, f"{key}.jpg")
        if not os.path.exists(f):
            req = urllib.request.Request(URL.format(key), headers={"User-Agent": "store-art/1.0"})
            data = urllib.request.urlopen(req, timeout=90).read()
            with open(f, "wb") as h:
                h.write(data)
        p = {**DEFAULT, **TUNE.get(key, {})}
        im = Image.open(f).convert("RGB")
        a = np.asarray(im, dtype=np.float32) / 255.0
        out = (grade(a, **p) * 255 + 0.5).astype(np.uint8)
        Image.fromarray(out).save(os.path.join(OUT, f"{key}.jpg"), quality=93, subsampling=0)
        sizes[key] = {"w": im.width, "h": im.height}
        print(key, im.size)
    with open(os.path.join(OUT, "sizes.json"), "w") as h:
        json.dump(sizes, h)
    # Film grain tile, laid over the photographs only (never over type or UI).
    rng = np.random.default_rng(7)
    g = np.clip(128 + rng.normal(0, 26, (512, 512)), 0, 255).astype(np.uint8)
    Image.fromarray(g, "L").save(os.path.join(OUT, "grain.png"))


if __name__ == "__main__":
    main()
