"""Generates assets/ui/header.jpg: a dark, warm stone texture for the top bar.

Seamless horizontally (every noise layer wraps), uniform vertically; the
bar's top-to-bottom shading and bevel lines come from CSS, so the texture
works at any bar height without scaling. Usage: python tools/make-header-texture.py
"""
import numpy as np
from PIL import Image

W, H = 1440, 128
rng = np.random.default_rng(20261217)


def periodic_noise(cell_x, cell_y):
    """Smooth value noise whose grid wraps horizontally."""
    gx, gy = W // cell_x, H // cell_y + 2
    grid = rng.random((gy, gx))
    xs = np.arange(W) / cell_x
    ys = np.arange(H) / cell_y
    x0 = np.floor(xs).astype(int)
    y0 = np.floor(ys).astype(int)
    fx = xs - x0
    fy = ys - y0
    sx = fx * fx * (3 - 2 * fx)
    sy = fy * fy * (3 - 2 * fy)
    x1 = (x0 + 1) % gx
    x0 = x0 % gx
    a = grid[y0][:, x0]
    b = grid[y0][:, x1]
    c = grid[y0 + 1][:, x0]
    d = grid[y0 + 1][:, x1]
    top = a + (b - a) * sx
    bot = c + (d - c) * sx
    return top + (bot - top) * sy[:, None]


# Stone: broad mottling, stretched slightly horizontally, plus fine grain.
layers = [((160, 64), 0.45), ((80, 32), 0.25), ((32, 16), 0.15), ((16, 8), 0.08), ((8, 4), 0.05), ((4, 2), 0.02)]
stone = sum(periodic_noise(cx, cy) * amp for (cx, cy), amp in layers)
stone = (stone - stone.mean()) / stone.std()
grain = rng.normal(0, 1, (H, W))

lum = 42 + 7.5 * stone + 3.0 * grain

# Fine scratches: thin, mostly horizontal dark strokes that wrap at the edges.
scratch = np.zeros((H, W))
for _ in range(70):
    x = rng.uniform(0, W)
    y = rng.uniform(4, H - 4)
    angle = rng.normal(0, 0.18)
    length = int(rng.uniform(25, 140))
    depth = rng.uniform(4, 11)
    for i in range(length):
        angle += rng.normal(0, 0.05)
        x = (x + np.cos(angle)) % W
        y = min(H - 1, max(0, y + np.sin(angle)))
        fade = np.sin(np.pi * i / length)
        scratch[int(y), int(x)] = max(scratch[int(y), int(x)], depth * fade)
# Soften the strokes by one pixel.
scratch = np.maximum(scratch, 0.45 * np.roll(scratch, 1, axis=0))
lum -= scratch

# Warm tint as in the game's bar (red > blue > green).
rgb = np.stack([lum * 1.10, lum * 0.93, lum * 0.97], axis=-1)
img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")
img.save("assets/ui/header.jpg", quality=86, optimize=True, progressive=True)
print(img.size, round(float(lum.mean()), 1))
