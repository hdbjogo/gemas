# Monta os ícones do app (icon-512.png, icon-192.png, apple-touch-icon.png) com 4 pedras de acrílico
# já renderizadas por gems.py, sobre o fundo roxo do jogo. Rode depois de gems.py:
#   flatpak run org.blender.Blender -b --factory-startup --python-exit-code 1 -P $PWD/blender/icon.py -- $PWD
import os
import sys

import bpy
import numpy as np

root = sys.argv[sys.argv.index("--") + 1]
S = 1024  # monta em 2x e reduz no fim


def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(im)
    return a


def resize(a, size):
    im = bpy.data.images.new("tmp", a.shape[1], a.shape[0], alpha=True)
    im.pixels[:] = a.ravel()
    im.scale(size, size)
    out = np.array(im.pixels[:], dtype=np.float32).reshape(size, size, 4)
    bpy.data.images.remove(im)
    return out


def blur(x, r, passes=3):
    for _ in range(passes):
        for axis in (0, 1):
            c = np.cumsum(np.pad(x, [(r + 1, r) if i == axis else (0, 0) for i in range(x.ndim)], mode="edge"), axis=axis)
            x = (np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis) - np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)) / (2 * r + 1)
    return x


# fundo: gradiente radial (pixels do Blender vão de baixo para cima)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
yy = 1 - yy
d = np.clip(np.sqrt((xx - .5) ** 2 + (yy - .2) ** 2) / .95, 0, 1)[..., None]
# imagens de 8 bits: pixels em sRGB, sem conversão
top, bot = np.array([0x3a, 0x27, 0x86]) / 255, np.array([0x11, 0x0c, 0x2c]) / 255
img = np.zeros((S, S, 4), dtype=np.float32)
img[..., :3] = top * (1 - d) + bot * d
img[..., 3] = 1

# (pedra, centro x, centro y em fração, de cima para baixo)
GEMS = [(0, .3125, .3125), (4, .6875, .3125), (3, .3125, .6875), (2, .6875, .6875)]
tile = int(S * .575)
for idx, cx, cy in GEMS:
    g = resize(load(os.path.join(root, "gems", f"acrylic-{idx}.png")), tile)
    x0 = int(cx * S - tile / 2)
    y0 = int((1 - cy) * S - tile / 2)  # inverte y
    # sombra
    sh = blur(g[..., 3], 10) * .55
    sy = max(0, y0 - int(S * .02))
    region = img[sy:sy + tile, x0:x0 + tile, :3]
    region *= (1 - sh[..., None])
    # pedra (alfa reto)
    a = g[..., 3:4]
    region = img[y0:y0 + tile, x0:x0 + tile, :3]
    img[y0:y0 + tile, x0:x0 + tile, :3] = g[..., :3] * a + region * (1 - a)

for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
    out = resize(img, size)
    im = bpy.data.images.new(name, size, size, alpha=False)
    im.pixels[:] = out.ravel()
    im.filepath_raw = os.path.join(root, name)
    im.file_format = "PNG"
    im.save()
    print("[icon] ok", name)
