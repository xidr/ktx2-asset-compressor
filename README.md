# KTX2 Asset Compressor

In a writable local User Data folder, a GM can open the native File Picker, choose **Convert to KTX2** on a static WebP row, and preview the generated filename. The module encodes the texture in the browser and uploads it through Foundry. Converting `maps/inn.webp` creates a file named `maps/inn-<uuid>.ktx2` alongside the original. Each conversion gets a fresh UUID.

With **Use it in the current field** checked, a matching upload confirmation fills the original field if it is still open. Save the tile normally to keep the change.

For a large map that the encoder processes in strips, the **Preset** menu starts on **Higher detail (UASTC)**. To reduce the stored file size, choose **Compact KTX2 (UASTC + Zstandard)** when it appears, then click **Convert**. Both choices keep the original resolution and the same image quality. Compact adds lossless compression, which can take longer and may still produce a larger file than the WebP.

Choose Compact separately for each conversion. Your saved preset for smaller images stays in effect the next time you open one. **Restore defaults** selects Higher detail for the current strip conversion and restores **Smaller file (ETC1S)** as the preset for smaller images.

[First conversion and acceptance checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md) · [Knowledge index](knowledge%20base/INDEX.md) · [Agent instructions](AGENTS.md)

## Project setup

The initial knowledge base was assembled from the generalized and module Foundry templates at `857beef8025b080d7ceac6293fe3f6b960037acb`. The knowledge base was upgraded to template revision `25bbaddf5cd894636197c36070f59967b39b3189` to keep its guidance in Git. Foundry reads this module from `Data/modules/ktx2-asset-compressor/`. Use the project settings for worktree setup and test-world details.
