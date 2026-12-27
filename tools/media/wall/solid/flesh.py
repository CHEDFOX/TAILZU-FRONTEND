"""People, in plaster. A body is a number of rods and balls melted into each other (distance fields), and then a skin is laid over it."""
import numpy as np
from skimage.measure import marching_cubes
from kit import box, mesh, mat, lin, PLASTER
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def cap(P, a, b, ra, rb): a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((P - a) @ d) / max(1e-9, d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def egg(P, c, r): r = np.array(r, float); q = (P - np.array(c, float)) / r; n = np.linalg.norm(q, axis=-1); return (n - 1) * r.min()
def chain(P, J, R, k=0.12):
    d = None
    for i in range(len(J) - 1): e = cap(P, J[i], J[i + 1], R[i], R[i + 1]); d = e if d is None else smin(d, e, k)
    return d
def skin(name, f, lo, hi, step, m):
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; P = np.stack(np.meshgrid(*ax, indexing="ij"), -1).astype(np.float32); V, F, _, _ = marching_cubes(f(P), 0, spacing=(step,) * 3); V += np.array(lo); return mesh(name, V.tolist(), [tuple(int(i) for i in t[::-1]) for t in F], [m])
plaster = lambda: mat("plaster", PLASTER, 0.92, 0.35, 3.2, 0.12, 0.10)
clay = lambda: mat("clay", lin("#A98A78"), 0.86, 0.35, 3.4, 0.14, 0.10)
wool = lambda: mat("wool", lin("#5A5F6C"), 0.98, 0.9, 5.0, 0.05, 0.12)
def hand():
    """A right hand that comes from the right and holds something between a thumb (this side) and two fingers (the other). In brick coordinates."""
    F = [([(3.7, .95, 1.45), (2.2, 1.45, 1.10), (1.45, 1.12, .68), (.95, .76, .40)], (.50, .44, .39, .34)), ([(3.8, 1.15, .55), (2.2, 1.75, .18), (1.45, 1.35, -.05), (.98, .79, -.18)], (.52, .46, .41, .35)), ([(4.0, 1.1, -.35), (2.8, 1.75, -.85), (2.15, 1.2, -1.15), (2.55, .55, -1.15)], (.50, .44, .39, .34)), ([(4.4, .85, -1.15), (3.5, 1.35, -1.65), (2.95, .85, -1.9), (3.3, .35, -1.8)], (.44, .38, .34, .30))]
    T = ([(5.5, -.75, .15), (4.05, -1.62, .02), (2.45, -1.40, .10), (1.22, -.83, .08)], (.80, .56, .46, .37)); W = (7.6, -.35, .55)
    def f(P):
        p = None
        for J, R in F: e = cap(P, J[0], W, .66, .92); p = e if p is None else smin(p, e, .5)
        p = smin(p, cap(P, T[0][0], (4.6, .3, .7), .85, .8), .6); p = smin(p, cap(P, W, (14, -2.2, 2.6), .98, 1.45), .6); d = None
        for J, R in F + [T]: e = smin(p, chain(P, J, R, .16), .38); d = e if d is None else smin(d, e, .07)
        return d
    sleeve = lambda P: np.maximum(np.abs(cap(P, (9.6, -1.0, 1.15), (17, -3.2, 3.6), 1.72, 2.3)) - .16, (P[..., 0] * -1 + 9.4 + 0.12 * np.sin(P[..., 1] * 3) + .1 * np.sin(P[..., 2] * 4)))
    nail = lambda P: smin(egg(P, (1.52, -1.27, .12), (.33, .09, .25)), egg(P, (1.40, -1.22, .12), (.28, .1, .24)), .05); return [("nail", skin("nail", nail, (.9, -1.6, -.3), (2.1, -.95, .6), .03, mat("nail", lin("#C9C3BC"), 0.6, spec=0.3))), ("skin", skin("hand", f, (.3, -3.9, -2.6), (14, 2.6, 4.4), .085, plaster())), ("sleeve", skin("sleeve", sleeve, (9, -6.2, -1.8), (17.5, 2.2, 6.8), .11, wool()))]
def person():
    """Somebody who has nothing to do: they sit, their hands behind their head, and look. Fifty high, with their back to us."""
    def flesh(P):
        d = egg(P, (0, 1.2, 45.4), (3.25, 3.9, 4.5)); d = smin(d, cap(P, (0, .2, 37), (0, .8, 42), 2.1, 1.9), .8)
        for e in (-1, 1):
            h = cap(P, (e * 7.6, -.9, 44.6), (e * 3.0, -3.0, 45.6), 1.25, 1.15)
            for i in range(4): h = smin(h, cap(P, (e * 2.8, -3.2, 46.9 - i * .95), (e * (-1.0 if e > 0 else -.6), -3.75 - .25 * (e > 0), 47.2 - i * .95), .62, .5), .16)
            d = np.minimum(d, h)
        return d
    def shirt(P):
        d = smin(egg(P, (0, 0, 21.5), (7.0, 5.4, 5.2)), cap(P, (0, -.6, 23), (0, -.2, 34), 5.4, 5.2), 2.5)
        for e in (-1, 1): d = smin(d, cap(P, (e * 1.5, 0, 36.2), (e * 6.6, 0, 35.6), 2.5, 2.7), 1.6); d = smin(d, chain(P, [(e * 6.8, 0, 35.8), (e * 14.2, 2.2, 42.6), (e * 7.2, -.8, 44.6)], (2.6, 2.2, 1.75), .5), .9)
        return d + .10 * np.sin(P[..., 2] * 1.7 + P[..., 0] * .8) * np.exp(-((P[..., 2] - 26) / 9) ** 2)
    def legs(P):
        d = None
        for e in (-1, 1): q = chain(P, [(e * 3.2, 1, 19), (e * 4.6, 16, 19.5), (e * 2.0 + 2, 30, 4)], (3.6, 2.9, 1.9), .6); q = smin(q, cap(P, (e * 2 + 2, 30.4, 3.4), (e * 3 + 2, 32, 7.4), 1.6, 1.3), .4); d = q if d is None else np.minimum(d, q)
        return d
    def hair(P): d = egg(P, (0, .5, 46.3), (3.75, 4.2, 4.6)); d = np.maximum(d, -(P[..., 1] * -1 + (P[..., 2] - 44) * .55 + 2.6)); return smin(d, egg(P, (0, -1.2, 51.6), (1.9, 1.9, 1.7)), .5) + .05 * np.sin(P[..., 0] * 9 + 2 * np.sin(P[..., 2] * .7))
    dark = mat("hair", lin("#1B1A1D"), 0.8, 0.6, 7, 0.2); return [skin("flesh", flesh, (-9.5, -6, 34), (9.5, 6.5, 51), .24, plaster()), skin("shirt", shirt, (-18, -8, 14), (18, 8, 48), .4, wool()), skin("legs", legs, (-9, -5, 1), (11, 36, 25), .45, mat("cloth", lin("#343843"), 0.95, 0.7, 5, 0.05)), skin("hair", hair, (-5.5, -5.6, 40), (5.5, 6, 54), .2, dark), mesh("seat", *box(21, 19, 16.4, 2.2, 6, (0, -.5, 8.2)), [mat("felt", lin("#4A4D57"), 1.0, 0.9, 6, 0.0)])]
def pointing():
    """A right hand that points: the tip of the finger is at 0, it points along y, the arm is a long way behind it. The palm is down, the thumb on the left."""
    F = [([(1.95, -7.3, .35), (2.05, -5.1, -.25), (1.95, -5.7, -1.95), (1.9, -7.4, -2.1)], (.95, .84, .76, .66)), ([(3.45, -7.8, .1), (3.55, -5.9, -.55), (3.45, -6.4, -2.15), (3.4, -7.9, -2.2)], (.90, .80, .72, .62)), ([(4.75, -8.5, -.25), (4.8, -7.0, -.95), (4.7, -7.4, -2.2), (4.6, -8.5, -2.3)], (.78, .68, .60, .52))]
    I = ([(0, -.60, 0), (.06, -2.2, .16), (.16, -4.3, .34), (.32, -7.0, .30)], (.60, .69, .77, .93)); T = ([(-.3, -10.6, -1.0), (-1.15, -8.4, -1.9), (-.1, -6.4, -2.55), (1.3, -5.2, -2.75)], (1.15, .92, .78, .62)); W = (2.3, -13.6, -.5)
    def f(P):
        p = None
        for J, R in F + [I]: k = J[0] if R is not I[1] else J[3]; e = cap(P, k, W, .93, 1.55); p = e if p is None else smin(p, e, .7)
        p = smin(p, cap(P, T[0][0], (2.4, -9.4, -.9), 1.15, 1.35), .8); p = smin(p, cap(P, W, (3.4, -30, -1.6), 1.75, 2.7), .9); d = None
        for J, R in F + [T]: e = chain(P, J, R, .2); d = e if d is None else smin(d, e, .10)
        d = smin(d, p, .45); g = chain(P, *I, .25); g = g + .035 * sum(np.exp(-((P[..., 1] + q) / .07) ** 2) for q in (2.05, 2.25, 4.15, 4.35)) * (P[..., 2] > 0) + .03 * np.exp(-((P[..., 1] + 2.0) / .06) ** 2) * (P[..., 2] < 0); return smin(d, g, .3)
    nail = lambda P: np.maximum(egg(P, (0, -.62, .40), (.43, .62, .235)), -(P[..., 2] - .30)); return [skin("point", f, (-3.2, -24, -6), (7.8, .3, 3.4), .12, clay()), skin("nail2", nail, (-.6, -1.4, .2), (.6, .2, .8), .03, mat("nail2", lin("#D2B7A6"), 0.42, spec=0.35))]
