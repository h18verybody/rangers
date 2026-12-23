from colorsys import rgb_to_hsv, hsv_to_rgb
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
OUT = ROOT / 'asteroid-explosions'
OUT.mkdir(exist_ok=True)
for index in range(1, 7):
    source = Image.open(ROOT / f'exp-asteroid{index}.png').convert('RGB')
    half = source.crop((0, 0, source.width // 2, source.height))
    side = min(half.size)
    cx, cy = half.width / 2, half.height / 2
    crop = half.crop((round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2)))
    crop = crop.resize((768, 768), Image.Resampling.LANCZOS)
    pixels = []
    for r, g, b in crop.getdata():
        brightness = max(r, g, b)
        # Remove compression specks from the otherwise pure black background.
        cool_artifact = b > r * 1.16 and b > g * 1.12
        alpha = 0 if cool_artifact else min(255, round(brightness * 1.1))
        pixels.append((r, g, b, alpha))
    normal = Image.new('RGBA', crop.size)
    normal.putdata(pixels)
    normal.save(OUT / f'normal-{index:02}.webp', 'WEBP', quality=82, method=2, alpha_quality=90)

    red_pixels = []
    for r, g, b, alpha in pixels:
        h, s, v = rgb_to_hsv(r / 255, g / 255, b / 255)
        if s > 0.2 and (h < 0.16 or h > 0.94):
            h = 0.985
            s = min(1.0, s * 1.12)
            rr, gg, bb = hsv_to_rgb(h, s, v)
            r, g, b = round(rr * 255), round(gg * 255), round(bb * 255)
        red_pixels.append((r, g, b, alpha))
    red = Image.new('RGBA', crop.size)
    red.putdata(red_pixels)
    red.save(OUT / f'red-{index:02}.webp', 'WEBP', quality=82, method=2, alpha_quality=90)

