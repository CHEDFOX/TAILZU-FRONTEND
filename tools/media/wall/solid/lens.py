"""What happens to the light between the stage and the eye: beams out of the box, a glow round what is bright, a film that does not mind, and grain.
    python lens.py <pictures (exr + json)> <out.mp4> [--first 0] [--last 383] [--jobs 4] [--still <dir>] [--width 1080] [--look plain]"""
import sys, os, json, subprocess, numpy as np
from multiprocessing import Pool
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter, map_coordinates, zoom
src, dst = sys.argv[1:3]; opt = dict(zip(sys.argv[3::2], sys.argv[4::2])); PER = 12
def read(p):
    w, h = map(int, subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", p], capture_output=True, text=True).stdout.strip().split(",")[:2]); r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", p, "-f", "rawvideo", "-pix_fmt", "gbrpf32le", "-"], capture_output=True).stdout; g = np.frombuffer(r, "<f4").reshape(3, h, w); return np.nan_to_num(np.stack([g[2], g[0], g[1]], -1)).clip(0, 60)
smooth = lambda k: (lambda q: q * q * (3 - 2 * q))(np.clip(k, 0, 1))
def scale(a, s, u, v):  # bigger (s > 1) round a point
    h, w = a.shape[:2]; Y, X = np.mgrid[0:h, 0:w].astype(np.float32); Y = (Y - v * h) / s + v * h; X = (X - u * w) / s + u * w; return np.stack([map_coordinates(a[..., i], [Y, X], order=1, mode="constant") for i in range(3)], -1)
def beams(x, u, v, k):  # light that runs away from the box through dusty air: whatever stands in the way leaves its shadow in it
    a = np.maximum(0, x - 0.34); a = a / (1 + a * 0.25); s = 1.045
    for i in range(6): a = 0.5 * (a + 0.93 * scale(a, s, u, v)); s = s * s if s < 1.6 else 1.6
    return a * k
def film(x):  # shadows that stay dark, lights that roll off, colours that stay themselves
    x = x * 0.74; L = x @ np.array((.25, .62, .13)); m = x.max(-1); over = smooth((m - 1.7) / 6)[..., None] * 0.5; x = x * (1 - over) + over * m[..., None] * np.array((1.0, .86, .80)) * (x > 0); a, b, c, d, e = 2.51, .03, 2.43, .59, .14; y = np.clip(x * (a * x + b) / (x * (c * x + d) + e), 0, 1); return np.where(y <= .0031308, 12.92 * y, 1.055 * np.maximum(y, 1e-9) ** (1 / 2.4) - .055)
FIRST = None
def develop(f, first=None):
    x = read(f"{src}/{f:04d}.exr"); j = json.load(open(f"{src}/{f:04d}.json")); b = f / PER; h, w = x.shape[:2]; g = h / 1280
    if first is not None and b > 28.6:  # what the eye sees
        end = 0.90; z = min(1.0, end / max(j["pupil"], 1e-3)); fit = z * 40 and z * j["lens"] / 40; u, v = j["u"], j["v"]; pic = scale(first, fit, .5, .5); sh = np.roll(pic, (int(round((v - .5) * h)), int(round((u - .5) * w))), (0, 1)); Y, X = np.mgrid[0:h, 0:w]; X = np.abs((X / w - u) / fit) * 2; Y = np.abs((Y / h - v) / fit) * 2; q = max(X.max(), Y.max()); edge = smooth((1 - np.hypot(X, Y * .9)) / .75); edge = edge + (1 - edge) * smooth((fit - .60) / .38); pic = sh * edge[..., None] * float(smooth((b - 28.6) / 1.2)); x = x * (1 - edge[..., None] * 0) + pic if 0 else np.maximum(x, pic)
    lo = zoom(gaussian_filter(x, (1.2 * g, 1.2 * g, 0)), (.5, .5, 1), order=1); c = np.array(j["mood"][:3]); red = b < 7 and b >= 2.5
    k = float(np.interp(b, [0, 1.6, 2.5, 7, 7.2, 12, 18, 18.3, 20.8, 21.6, 26, 27.2, 29, 30, 32], [.3, .7, .75, .65, .27, .42, .42, .75, .8, .25, .3, .4, .3, 0, .3])); u, v = j["u"], j["v"]
    tint = c * .96 + .04 * c.max() if (red or b >= 18.0) and b < 21 else None; tone = (lambda q: q) if tint is None else (lambda q: (.80 * q.max(-1) * (.55 if red else .8))[..., None] * tint + (.05 if red else .18) * q)
    if b > 30 and first is not None: v = .5 + (json.load(open(f"{src}/0000.json"))["v"] - .5) * fit
    ray = beams(lo, u, v, k) if j["d"] > 0 and k > .01 else lo * 0; blo = sum(wt * gaussian_filter(np.maximum(0, lo - th), (s * g, s * g, 0)) for s, wt, th in ((4, .14, .6), (14, .13, .45), (46, .13, .3)))
    add = zoom(tone(gaussian_filter(ray, (1.5 * g, 1.5 * g, 0)) + blo), (h / lo.shape[0], w / lo.shape[1], 1), order=1); x = x + add; Y, X = np.mgrid[0:h, 0:w]; r = np.hypot((X / w - .5) * .75, Y / h - .5); x = x * (1 - .55 * smooth((r - .25) / .45))[..., None]
    y = film(x); L = x @ np.array((.35, .55, .10)); hi, lo_ = maximum_filter(L, 3), minimum_filter(L, 3); m = gaussian_filter(((hi > .55) & (lo_ < .6 * hi)).astype(np.float32), .9)[..., None].clip(0, 1) ** .5; y = y + m * (gaussian_filter(y, (1.0, 1.0, 0)) - y); soft = gaussian_filter(y, (1.1 * g, 1.1 * g, 0)); y = y + .35 * (1 - m) * (y - soft); rng = np.random.default_rng(f); n = gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), .55); y = y + (n * .011 * (1 - .5 * y.mean(-1)))[..., None]; return (np.clip(y, 0, 1) * 65535 + .5).astype("<u2")
def plain(f, first=None):  # daylight: nothing but a glow round what is bright (the less, the more of it is bright), soft corners and grain
    x = read(f"{src}/{f:04d}.exr"); h, w = x.shape[:2]; g = h / 1280; lo = zoom(gaussian_filter(x, (1.2 * g, 1.2 * g, 0)), (.5, .5, 1), order=1); add = sum(wt * gaussian_filter(np.maximum(0, lo - th), (s * g, s * g, 0)) for s, wt, th in ((5, .16, .62), (18, .14, .55), (60, .16, .5))) * min(1, .10 / max(1e-3, float((lo.max(-1) > .75).mean()))) ** 1.5; x = x + zoom(add, (h / lo.shape[0], w / lo.shape[1], 1), order=1); Y, X = np.mgrid[0:h, 0:w]; r = np.hypot((X / w - .5) * .75, Y / h - .5); x = 1.12 * x * (1 - .16 * smooth((r - .25) / .45))[..., None]
    y = film(x); L = y @ np.array((.35, .55, .10)); hi, lo_ = maximum_filter(L, 3), minimum_filter(L, 3); m = gaussian_filter((hi - lo_ > .10).astype(np.float32), .9)[..., None].clip(0, 1) ** .5; y = y + m * (gaussian_filter(y, (.85, .85, 0)) - y); soft = gaussian_filter(y, (1.1 * g, 1.1 * g, 0)); y = y + .30 * (1 - m) * (y - soft); n = gaussian_filter(np.random.default_rng(f).standard_normal((h, w)).astype(np.float32), .55); y = y + (n * .010 * (1 - .5 * y.mean(-1)))[..., None]; return (np.clip(y, 0, 1) * 65535 + .5).astype("<u2")
def work(a): f, first = a; return (plain if opt.get("--look") == "plain" else develop)(f, first).tobytes()
if __name__ == "__main__":
    a, z = int(opt.get("--first", 0)), int(opt.get("--last", 383)); first = read(f"{src}/0000.exr") if os.path.exists(f"{src}/0000.exr") else None; fs = [f for f in range(a, z + 1) if os.path.exists(f"{src}/{f:04d}.json")]; h, w = read(f"{src}/{fs[0]:04d}.exr").shape[:2]; pool = Pool(int(opt.get("--jobs", 4)))
    if "--still" in opt:
        os.makedirs(opt["--still"], exist_ok=True)
        for f, r in zip(fs, pool.imap(work, [(f, first) for f in fs])): subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{w}x{h}", "-i", "-", f"{opt['--still']}/{f:04d}.jpg", "-q:v", "2"][:-2] , input=r)
    else:
        W = int(opt.get("--width", 1080)); e = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{w}x{h}", "-r", "24", "-i", "-", "-vf", f"scale={W}:{W * 16 // 9}:flags=lanczos,unsharp=5:5:0.35:3:3:0,noise=alls=2:allf=t,format=yuv420p", "-c:v", "libx264", "-preset", "slow" if W > 600 else "veryfast", "-crf", "20", "-maxrate", "20M", "-bufsize", "40M", "-movflags", "+faststart", dst], stdin=subprocess.PIPE)
        for r in pool.imap(work, [(f, first) for f in fs]): e.stdin.write(r)
        e.stdin.close(); e.wait()
    pool.close(); print("DONE", len(fs), dst)
