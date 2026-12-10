"""Generate one static sRGB WebP with asymmetric landmarks using libwebp."""
import ctypes as c
import os
from pathlib import Path
import sys

width, height = map(int, sys.argv[1:3])
destination = Path(sys.argv[3])
lib = c.CDLL(os.environ.get("WEBP_LIBRARY", "libwebp.so.7"))
lib.WebPEncodeRGBA.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_int, c.c_float, c.POINTER(c.c_void_p)]
lib.WebPEncodeRGBA.restype = c.c_size_t
lib.WebPFree.argtypes = [c.c_void_p]

# One native RGBA surface, a handful of distinct scanlines and the compressed result.
pixels = (c.c_ubyte * (width * height * 4))()
bands = {}
first = width * 2 // 7
middle = width * 5 // 14
for y in range(height):
    key = (y // 256 % 2, y < 256, y % 256 < 4, y >= height - 12)
    if key not in bands:
        alt, opaque, edge, end = key
        bands[key] = (bytes((210 if edge else 45 + alt * 40, 190 if end else 60, 100, 255)) * first
                      + bytes((40, 90, 170, 255 if opaque else 124)) * middle
                      + bytes((201, 60, 25, 255 if opaque else 0)) * (width - first - middle))
    c.memmove(c.addressof(pixels) + y * width * 4, bands[key], width * 4)

encoded = c.c_void_p()
size = lib.WebPEncodeRGBA(pixels, width, height, width * 4, 80, c.byref(encoded))
if not size:
    raise RuntimeError("libwebp failed to encode the qualification map")
try:
    destination.write_bytes(c.string_at(encoded, size))
finally:
    lib.WebPFree(encoded)
