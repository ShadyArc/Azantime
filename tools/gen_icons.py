"""Draws the launcher and notification icons: a crescent with a star."""
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
SS = 4  # supersample factor

GREEN = (31, 157, 118, 255)
DEEP = (6, 44, 34, 255)


def star(d, cx, cy, r, fill):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.42
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=fill)


def glyph(size, fg=(255, 255, 255, 255), bg=None, radius=None, circle=False, scale=1.0):
    """Crescent + star, optionally on a rounded/circular coloured plate."""
    S = size * SS
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if bg:
        if circle:
            d.ellipse([0, 0, S - 1, S - 1], fill=bg)
        else:
            d.rounded_rectangle([0, 0, S - 1, S - 1], radius=radius or S * 0.22, fill=bg)

    c = S / 2
    R = S * 0.30 * scale                     # outer disc of the crescent
    cx, cy = c - S * 0.035 * scale, c

    plate = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plate)
    pd.ellipse([cx - R, cy - R, cx + R, cy + R], fill=fg)
    # bite out the inner disc to leave a crescent
    r2 = R * 0.80
    ox, oy = cx + R * 0.42, cy - R * 0.06
    pd.ellipse([ox - r2, oy - r2, ox + r2, oy + r2], fill=(0, 0, 0, 0))
    img.alpha_composite(plate)

    star(d, cx + R * 0.86, cy - R * 0.62, R * 0.30, fg)
    return img.resize((size, size), Image.LANCZOS)


def save(img, *parts):
    p = os.path.join(RES, *parts)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    img.save(p)
    return p


DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

for dpi, k in DENS.items():
    n = int(48 * k)
    save(glyph(n, bg=GREEN, radius=n * 0.21), f"mipmap-{dpi}", "ic_launcher.png")
    save(glyph(n, bg=GREEN, circle=True), f"mipmap-{dpi}", "ic_launcher_round.png")
    # adaptive foreground: glyph lives inside the 66% safe zone of a 108dp canvas
    fn = int(108 * k)
    save(glyph(fn, scale=0.62), f"mipmap-{dpi}", "ic_launcher_foreground.png")
    # status-bar icon: white silhouette on transparent, 24dp
    sn = int(24 * k)
    save(glyph(sn, scale=1.15), f"drawable-{dpi}", "ic_stat_azan.png")

save(glyph(96, scale=1.15), "drawable", "ic_stat_azan.png")

# adaptive-icon background colour
os.makedirs(os.path.join(RES, "values"), exist_ok=True)
with open(os.path.join(RES, "values", "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
            '    <color name="ic_launcher_background">#1F9D76</color>\n</resources>\n')

# a 512px store icon, handy for Play Console later
save(glyph(512, bg=GREEN, radius=512 * 0.21), "..", "..", "..", "..", "..", "app-icon-512.png")
print("icons written")
