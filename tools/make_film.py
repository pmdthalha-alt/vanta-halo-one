"""Generate the VANTA Halo One film frames (procedural) and encode an MP4 + poster.

Renders 120 frames at 1280x704, 24 fps (5 s), then encodes with ffmpeg.
Usage: python tools\make_film.py
"""
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1280, 704
N_FRAMES = 120
FPS = 24
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "assets", "video")
TMP_DIR = os.path.join(os.path.dirname(__file__), "..", "assets", "video", "_frames")

LIME = (198, 255, 58)
CYAN = (70, 230, 211)
BLACK = (22, 28, 26)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def base_bg(t):
    """Dark studio background with a soft radial glow that slowly shifts."""
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        v = lerp((4, 6, 5), (10, 16, 14), y / H)
        d.line([(0, y), (W, y)], fill=v)
    # soft radial glow at center
    cx, cy = W // 2, H // 2 + 20
    rad = max(W, H) * (0.5 + 0.05 * np.sin(t / 8.0))
    g = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(g)
    gd.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(70, 230, 211, 40))
    g = g.filter(ImageFilter.GaussianBlur(18))
    bg = Image.alpha_composite(img.convert("RGBA"), g).convert("RGB")
    return bg


def draw_headphones(img, t):
    """Stylized matte-black over-ear headphones with a slow float."""
    d = ImageDraw.Draw(img)
    cx = W // 2
    cy = H // 2
    # earcups: rounded rects
    for sx in (-1, 1):
        x = cx + sx * 150
        d.rounded_rectangle([x - 52, cy - 95, x + 52, cy + 95], radius=48, fill=(28, 34, 32), outline=(60, 80, 76), width=2)
        # cyan rim accent
        d.rounded_rectangle([x - 52, cy - 95, x + 52, cy + 95], radius=48, outline=CYAN, width=3)
    # headband: arc over the top
    d.arc([cx - 150, cy - 190, cx + 150, cy + 10], start=180, end=360, fill=(28, 34, 32), width=14)
    # center glow dot on headband
    d.ellipse([cx - 10, cy - 150, cx + 10, cy - 130], fill=LIME, outline=(0, 0, 0), width=2)
    # yokes
    for sx in (-1, 1):
        x = cx + sx * 150
        d.line([x, cy - 90, x, cy + 95], fill=(40, 50, 47), width=10)


def draw_rings(img, t):
    """Expanding sound-wave rings (lime + cyan) centered on the headphones."""
    d = ImageDraw.Draw(img)
    cx, cy = W // 2, H // 2
    n = 3
    for i in range(n):
        # radius grows with time
        r = 170 + (t * 6.0) * (i + 1)
        alpha = max(0, 160 - t * 1.2)
        color = LIME if i % 2 == 0 else CYAN
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color, width=5)
        # inner ring for extra ripple
        d.ellipse([cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7], outline=color, width=2)


def draw_dust(img, t):
    """Drifting dust particles."""
    d = ImageDraw.Draw(img)
    import random
    random.seed(int(t))
    for i in range(26):
        x = (i * 97 + t * 2) % (W - 6)
        y = (i * 53 + t * 1.3) % (H - 6)
        r = 1 + (i % 3)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(230, 245, 230), outline=None)


def render_frame(t):
    img = base_bg(t)
    draw_rings(img, t)
    draw_headphones(img, t)
    draw_dust(img, t)
    return img


def main():
    os.makedirs(TMP_DIR, exist_ok=True)
    for t in range(N_FRAMES):
        img = render_frame(t)
        img.save(os.path.join(TMP_DIR, f"f_{t:03d}.png"))
    # assemble video with ffmpeg
    pattern = os.path.join(TMP_DIR, "f_%03d.png").replace("\\", "/")
    subprocess.run([
        "ffmpeg", "-y", "-framerate", str(FPS), "-start_number", "0",
        "-i", pattern,
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-crf", "18", "-movflags", "+faststart",
        os.path.join(OUT_DIR, "film-01.mp4"),
    ], check=True)
    # poster: first frame
    first = os.path.join(TMP_DIR, "f_000.png")
    subprocess.run([
        "ffmpeg", "-y", "-i", first,
        "-frames:v", "1",
        os.path.join(OUT_DIR, "film-01-poster.jpg"),
    ], check=True)
    print(f"Wrote {N_FRAMES} frames to {TMP_DIR}")
    print(f"Wrote film-01.mp4 and film-01-poster.jpg to {OUT_DIR}")


if __name__ == "__main__":
    main()
