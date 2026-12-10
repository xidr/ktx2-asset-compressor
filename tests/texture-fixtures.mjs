export const stripBounds = Object.freeze({maxWidth: 12800, maxHeight: 12800, maxPixels: 163840000});

// 4×4 static WebP generated in Chromium. Its decoded RGBA pixels were
// encoded as mipmapped ETC1S with the vendored Basis Universal v2_50.
export const webp = Buffer.from("UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoEAAQAAUAmJZgCdLoAA5gA/vaVl/4hzoc6HL/39bXtvDCgAAA=", "base64");

export function chunk(tag, data) {
  const header = Buffer.alloc(8);
  header.write(tag);
  header.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
}

export function webpContainer(...chunks) {
  return chunk("RIFF", Buffer.concat([Buffer.from("WEBP"), ...chunks]));
}

export function exifOrientation(value, {prefixed = false} = {}) {
  // Little-endian TIFF with one IFD0 entry: Orientation, SHORT, count 1.
  const tiff = Buffer.from("49492a0008000000010012010300010000000000000000000000", "hex");
  tiff.writeUInt16LE(value, 18);
  return chunk("EXIF", prefixed ? Buffer.concat([Buffer.from("Exif\0\0"), tiff]) : tiff);
}

export const etc1s = Buffer.from(
  "q0tUWCAyMLsNChoKAAAAAAEAAAAEAAAABAAAAAAAAAAAAAAAAQAAAAMAAAABAAAAmAAAACwAAADEAAAAJAAAAOgAAAAAAAAA"
  + "qwAAAAAAAACVAQAAAAAAAAEAAAAAAAAAAAAAAAAAAACUAQAAAAAAAAEAAAAAAAAAAAAAAAAAAACTAQAAAAAAAAEAAAAAAAAA"
  + "AAAAAAAAAAAsAAAAAAAAAAIAKACjAQIAAwMAAAgAAAAAAAAAAAA/AAAAAAAAAAAA/////x8AAABLVFh3cml0ZXIAQmFzaXMg"
  + "VW5pdmVyc2FsIDIuNTAAAAEAAQArAAAABQAAACsAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAA"
  + "AAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAcAEAAAAAAAAwgOYEgAAAAAAgj5YTAQAEwAAAAAAAAgCYAYAAAAAAAAJNFRVVVUF"
  + "AMFEAAAAAAAA8l8tAJgAAAAAAABACAATAAIAAAAAiAHABAAAAAAAAAIIAAAAAA==", "base64");
