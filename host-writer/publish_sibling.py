"""Linux publication helper. Its request and final authorization come from the host adapter."""
import errno
import os
import shutil
import stat
import struct
import sys
from contextlib import ExitStack


def require(condition, code=errno.EINVAL):
    if not condition:
        raise OSError(code, os.strerror(code))


def mount_id(fd):
    with open(f"/proc/self/fdinfo/{fd}", encoding="ascii") as info:
        return next(line for line in info if line.startswith("mnt_id:"))


def check_source(fd):
    size = os.fstat(fd).st_size
    header = os.pread(fd, 12, 0)
    require(header[:4] == b"RIFF" and header[8:] == b"WEBP"
            and int.from_bytes(header[4:8], "little") == size - 8)
    cursor = 12
    images = 0
    while cursor < size:
        chunk = os.pread(fd, 18, cursor)
        require(len(chunk) >= 8)
        kind, length = struct.unpack_from("<4sI", chunk)
        if kind == b"VP8X":
            require(cursor == 12 and length == 10 and len(chunk) == 18 and not chunk[8] & 2)
        require(kind not in (b"ANIM", b"ANMF"))
        if kind in (b"VP8 ", b"VP8L"):
            images += 1
            if kind == b"VP8 ":
                require(length >= 10 and chunk[11:14] == b"\x9d\x01\x2a")
            else:
                require(length >= 5 and chunk[8:9] == b"\x2f")
        cursor += 8 + length + (length % 2)
    require(cursor == size and images == 1)


def check_ktx2(fd, size):
    # Check the pinned encoder's standalone 2D Basis container and all its
    # declared byte ranges. Entropy decoding stays in the encoder/renderer.
    header = os.pread(fd, 80, 0)
    require(len(header) == 80 and header[:12] == b"\xabKTX 20\xbb\r\n\x1a\n")
    fmt, unit, width, height, depth, layers, faces, levels, scheme = struct.unpack_from("<9I", header, 12)
    require(fmt == 0 and unit == 1 and depth == layers == 0 and faces == 1)
    require(width > 0 and height > 0 and width * height <= 12 * 1024 * 1024)
    require(1 <= levels <= max(width, height).bit_length() and scheme in (0, 1, 2))
    index = os.pread(fd, levels * 24, 80)
    require(len(index) == levels * 24)
    cursor = 80 + len(index)
    dfd, dfd_size, kvd, kvd_size, sgd, sgd_size = struct.unpack_from("<4I2Q", header, 48)
    require(dfd_size >= 28 and bool(sgd_size) == (scheme == 1))
    model = os.pread(fd, 1, dfd + 12)
    require(model == (b"\xa3" if scheme == 1 else b"\xa6"))
    sections = [(dfd, dfd_size), (kvd, kvd_size), (sgd, sgd_size)]
    for offset, length, _ in reversed(list(struct.iter_unpack("<QQQ", index))):
        require(length > 0)
        sections.append((offset, length))
    for offset, length in sections:
        if length == 0:
            require(offset == 0)
            continue
        require(cursor <= offset and offset + length <= size)
        cursor = offset + length
    require(cursor == size)


def publish(root, source_path, size):
    parts = source_path.split("/")
    require(os.path.isabs(root) and all(part not in ("", ".", "..") for part in parts))
    require(parts[-1].lower().endswith(".webp") and "\\" not in source_path)
    root = os.path.normpath(root)
    require(os.path.realpath(root) == root, errno.EACCES)
    with ExitStack() as stack:
        def open_fd(path, flags, parent=None, mode=0o600):
            fd = os.open(path, flags, mode, dir_fd=parent)
            stack.callback(os.close, fd)
            return fd

        flags = os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW
        directory = open_fd(root, flags)
        mount = mount_id(directory)
        for part in parts[:-1]:
            directory = open_fd(part, flags, directory)
            require(mount_id(directory) == mount, errno.EACCES)
        source = open_fd(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, directory)
        source_info = os.fstat(source)
        require(stat.S_ISREG(source_info.st_mode) and mount_id(source) == mount, errno.EACCES)
        check_source(source)

        stage = open_fd(".", os.O_TMPFILE | os.O_RDWR, directory, 0o644)
        with os.fdopen(stage, "wb", closefd=False) as output:
            shutil.copyfileobj(sys.stdin.buffer, output, length=128 * 1024)
        require(os.fstat(stage).st_size == size)
        check_ktx2(stage, size)
        os.fsync(stage)
        print("ready", flush=True)
        with os.fdopen(3, "rb") as control:
            require(control.readline() == b"publish\n", errno.EACCES)

        # Directory descriptors prevent a path substitution from redirecting the
        # write. The operator controls the mount tree and Data's ancestor paths.
        expected = os.path.join(root, *parts[:-1])
        require(os.readlink(f"/proc/self/fd/{directory}") == expected, errno.ESTALE)
        current = os.stat(parts[-1], dir_fd=directory, follow_symlinks=False)
        require(os.path.samestat(current, source_info)
                and current.st_ctime_ns == source_info.st_ctime_ns, errno.ESTALE)
        sibling = parts[-1][:-5] + ".ktx2"
        os.link(f"/proc/self/fd/{stage}", sibling, dst_dir_fd=directory, follow_symlinks=True)
        try:
            os.fsync(directory)
            stack.close()
        except OSError:
            # Publication already happened. A durability failure is ambiguous.
            print("error EUNCONFIRMED", flush=True)
            return
    print("created", flush=True)


if __name__ == "__main__":
    try:
        publish(sys.argv[1], sys.argv[2], int(sys.argv[3]))
    except OSError as error:
        print("error " + errno.errorcode.get(error.errno, "EIO"), flush=True)
