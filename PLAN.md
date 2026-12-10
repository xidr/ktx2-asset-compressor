# Increase the full-resolution limit and clarify unsupported presets

Continue the established CLI builder/reviewer workflow on task/maps-12800 from 8a778a7. The maintainer requested 12,800 × 12,800 support and a truthful no-preset presentation for a size-rejected input. Preserve the existing worker routing, per-user preference, and advisory-only GPU policy.

1. Qualify and enable a 12,800-pixel inclusive limit on each axis (163,840,000 pixels) for full-resolution UASTC strips. Retain the single-pass cutoff, both presets on eligible small files, saved options, and user-selected mipmaps.
2. On rejected size inspection show a localized “No preset available for this size” in the locked preset field; do not overwrite saved options, allow an encode, or mislabel other errors and completed jobs. On an eligible large map show UASTC and allow conversion even with the GPU warning.
3. Exercise real encoding of a 12,800-square fixture with and without mipmaps and strict KTX validation/transcoding. Cover out-of-range dimensions, placeholder translations, picker submission, and existing behavior. Update current product notes while preserving historic evidence. Review the tested commit prior to delivery.
