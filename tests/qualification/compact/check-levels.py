"""Independently check the indexed frame extent and hash each inflated level."""
import ctypes as c
from ctypes.util import find_library
import hashlib
import json
import mmap
import struct
import sys

path, mode, width, height, count = sys.argv[1:]
width, height, count = map(int, (width, height, count))
zstd = c.CDLL(find_library("zstd") or "libzstd.so.1")
zstd.ZSTD_findFrameCompressedSize.argtypes = [c.c_void_p, c.c_size_t]
zstd.ZSTD_findFrameCompressedSize.restype = c.c_size_t
zstd.ZSTD_decompress.argtypes = [c.c_void_p, c.c_size_t, c.c_void_p, c.c_size_t]
zstd.ZSTD_decompress.restype = c.c_size_t
with open(path, "rb") as file, mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_COPY) as data:
    assert data[:12] == b"\xabKTX 20\xbb\r\n\x1a\n"
    fields = struct.unpack_from("<13I2Q", data, 12)
    scheme = 2 if mode == "compact" else 0
    assert fields[:9] == (0, 1, width, height, 0, 0, 1, count, scheme)
    dfd_offset, dfd_size, kvd_offset, kvd_size, sgd_offset, sgd_size = fields[9:]
    assert (sgd_offset, sgd_size) == (0, 0)
    if kvd_size:
        # Whole-image Basis controls retain their original writer metadata.
        assert mode == "raw" and kvd_offset == dfd_offset + dfd_size and kvd_size % 4 == 0
    else:
        assert kvd_offset == 0
    assert dfd_offset == 80 + 24 * count
    dfd = data[dfd_offset:dfd_offset + dfd_size]
    assert dfd[12:16] == bytes((166, 1, 2, 0)) and dfd[31] in (0, 3)
    levels = []
    end = len(data)
    for i in range(count):
        w, h = max(1, width >> i), max(1, height >> i)
        offset, size, raw = struct.unpack_from("<3Q", data, 80 + i * 24)
        assert raw == 16 * ((w + 3) // 4) * ((h + 3) // 4)
        assert size and offset + size == end and offset >= dfd_offset + dfd_size
        end = offset
        if mode == "compact":
            assert data[offset:offset + 4] == b"\x28\xb5\x2f\xfd"
            address = c.addressof(c.c_char.from_buffer(data, offset))
            assert zstd.ZSTD_findFrameCompressedSize(address, size) == size, f"mip {i} must contain exactly one frame"
            blocks = c.create_string_buffer(raw)
            assert zstd.ZSTD_decompress(blocks, raw, address, size) == raw
        else:
            assert raw == size and offset % 16 == 0
            blocks = memoryview(data)[offset:offset + size]
        levels.append(dict(width=w, height=h, raw=raw, size=size, sha256=hashlib.sha256(blocks).hexdigest()))
        del blocks
    alignment = 1 if scheme else 16
    assert end == (dfd_offset + dfd_size + kvd_size + alignment - 1) // alignment * alignment
    print(json.dumps(dict(dfd=dfd.hex(), alpha=dfd[31] == 3, levels=levels)))
