"""Pixel cards as run-length strings, so the Worker can draw them as crisp <path> pixels (render/svg.ts PixelLayer)
instead of a PNG <image> that browsers may smooth when they scale it up.

Each row is a list of runs; each run is two characters: chr(48 + palette index, 0 = transparent) and chr(48 + length).
Rows are not separated: the decoder knows the width."""
from PIL import Image


def rle(im: Image.Image) -> dict:
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()
    pal, index, out = [], {}, []
    for y in range(h):
        x = 0
        while x < w:
            c = px[x, y]
            n = 1
            while x + n < w and px[x + n, y] == c:
                n += 1
            if c[3] == 0:
                i = 0
            else:
                assert c[3] == 255, 'cards are opaque or fully transparent'
                key = '#%02x%02x%02x' % c[:3]
                if key not in index:
                    index[key] = len(pal) + 1
                    pal.append(key)
                i = index[key]
            out.append(chr(48 + i) + chr(48 + n))
            x += n
    return {'w': w, 'h': h, 'pal': pal, 'runs': ''.join(out)}
