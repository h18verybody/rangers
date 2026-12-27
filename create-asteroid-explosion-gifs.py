from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
ASSET_DIR = ROOT / 'asteroid-explosions'
SIZE = 512
FRAME_COUNT = 36
FRAME_DURATION_MS = 70


def load_bursts(variant):
    bursts = []
    for index in range(1, 7):
        path = ASSET_DIR / f'{variant}-{index:02}.webp'
        with Image.open(path) as source:
            bursts.append(source.convert('RGBA').resize((SIZE, SIZE), Image.Resampling.LANCZOS))
    return bursts


def make_animation(variant, output_name):
    bursts = load_bursts(variant)
    frames = []
    for frame_index in range(FRAME_COUNT):
        t = frame_index / (FRAME_COUNT - 1)
        # Fast ignition, then a slower expansion and smoky fade.
        expansion = 1 - (1 - t) ** 2.2
        scale = .31 + expansion * .91
        fade = 1.0 if t < .58 else max(0, (1 - t) / .42)
        pose = t * (len(bursts) - 1)
        first_index = min(len(bursts) - 1, int(pose))
        next_index = min(len(bursts) - 1, first_index + 1)
        mix = pose - first_index
        source = Image.blend(bursts[first_index], bursts[next_index], mix)

        width = round(SIZE * scale)
        height = round(SIZE * scale)
        source = source.resize((width, height), Image.Resampling.LANCZOS)
        angle = (t - .5) * 7.0
        source = source.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
        x = (SIZE - source.width) // 2 + round(5 * (t - .5))
        y = (SIZE - source.height) // 2 - round(4 * (t - .5))
        canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        canvas.alpha_composite(source, (x, y))
        if fade < 1:
            canvas.putalpha(canvas.getchannel('A').point(lambda alpha: round(alpha * fade)))
        frames.append(canvas)

    # GIF transparency is binary, so dither the source alpha to retain soft smoke.
    indexed = []
    for frame in frames:
        indexed_frame = frame.convert('RGB').quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        palette = indexed_frame.getpalette()
        palette[255 * 3:255 * 3 + 3] = [0, 0, 0]
        indexed_frame.putpalette(palette)
        transparent = frame.getchannel('A').point(lambda alpha: 255 if alpha < 128 else 0).convert('1', dither=Image.Dither.FLOYDSTEINBERG)
        indexed_frame.paste(255, mask=transparent)
        indexed.append(indexed_frame)
    indexed[0].save(
        ROOT / output_name,
        save_all=True,
        append_images=indexed[1:],
        duration=FRAME_DURATION_MS,
        loop=0,
        optimize=False,
        disposal=2,
        transparency=255,
        background=255,
    )


make_animation('normal', 'asteroid-explosion-normal.gif')
make_animation('red', 'asteroid-explosion-red.gif')
