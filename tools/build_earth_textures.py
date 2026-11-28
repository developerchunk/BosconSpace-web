#!/usr/bin/env python3
"""Bake the Earth textures for the home page Mesh section into website/assets/earth/.

Source: NASA GIBS, EPSG:4326 tiles at level 3 (36 degrees per 512 px tile, 10 x 5 tiles).
  day   BlueMarble_NextGeneration, 2004-08-01 (NASA, public domain)
  night VIIRS_CityLights_2012 (NASA, public domain)
  clouds: three.js example texture earth_clouds_1024.png (three.js repo, MIT)

Writes equirectangular JPEGs at 4096 x 2048 (desktop) and 2048 x 1024 (phones), plus the cloud PNG.
Serving these from the site's own CDN replaces 130 runtime tile requests with 3 files.

Run:  python3 website/tools/build_earth_textures.py
"""
import io
import os
import subprocess
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'earth')
GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best'
LAYERS = {
    'day': ('BlueMarble_NextGeneration/default/2004-08-01/500m', 'jpeg'),
    'night': ('VIIRS_CityLights_2012/default/2012-01-01/500m', 'jpg'),
}
CLOUDS = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_clouds_1024.png'


def get(url):
    # curl uses the system certificate store; this Python build has none
    return subprocess.run(['curl', '-sSfL', '--max-time', '60', '-A', 'boscon-site-texture-build', url], check=True, capture_output=True).stdout


def bake(name, path, ext):
    z, cols, rows, ts = 3, 10, 5, 512
    full = Image.new('RGB', (cols * ts, rows * ts))
    for y in range(rows):
        for x in range(cols):
            tile = Image.open(io.BytesIO(get(f'{GIBS}/{path}/{z}/{y}/{x}.{ext}'))).convert('RGB')
            if tile.size != (ts, ts):
                sys.exit(f'{name} tile {y}/{x}: unexpected size {tile.size}')
            full.paste(tile, (x * ts, y * ts))
        print(f'{name}: row {y + 1} / {rows}')
    for w, q in ((4096, 84), (2048, 82)):
        img = full.resize((w, w // 2), Image.LANCZOS)
        f = os.path.join(OUT, f'{name}-{w}.jpg')
        img.save(f, 'JPEG', quality=q, optimize=True, progressive=True)
        print(f'wrote {f} ({os.path.getsize(f) // 1024} KB)')


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, (path, ext) in LAYERS.items():
        bake(name, path, ext)
    f = os.path.join(OUT, 'clouds-1024.png')
    open(f, 'wb').write(get(CLOUDS))
    print(f'wrote {f} ({os.path.getsize(f) // 1024} KB)')


if __name__ == '__main__':
    main()
