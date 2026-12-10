# Enable full-resolution strip conversion

The maintainer approved superseding the live rendering release gate. Use the existing linked checkout on task/encoder-size-policy at ab12ffa, with separate Difficult CLI builder and read-only CLI reviewer sessions. The worker owns routing and the Foundry conversion dialog owns presentation.

1. Publish the tested bounds for the pinned WASM32 worker, including 11,200 on each axis and 125,440,000 pixels. Preserve single-pass priority and both presets through 12,582,912 pixels, per-file UASTC selection and the saved mipmap preference.
2. On eligible input compare worker-inspected dimensions against the active GM renderer's WebGL texture limit. Show a localized, advisory-only warning before Convert when either dimension exceeds the limit, including single-pass inputs. An absent, unavailable or lost context cannot prevent conversion. Keep the existing preset and rejection messages accurate.
3. Exercise normal production worker and dialog paths, exact boundaries, warning presence/absence, conversion despite the warning and full-resolution output. Update the owning policy and feature notes, retaining historical live pilot evidence. Run targeted tests, the serial package suite and the size qualification matrix with the real shipping worker. Review the tested commit. Remove this task-only plan before delivery.
