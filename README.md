# KTX2 Asset Compressor

A GM can choose **Convert to KTX2** beside the texture field on a tile’s **Appearance** tab. It uses the current field value, including unsaved edits. In the native File Picker, use the conversion button on the source WebP row. For `inn.webp`, the row button is labeled **Convert inn.webp to KTX2**. Both entries require a writable local User Data folder.

Review the **Output KTX2** path and click **Convert**. The module encodes the texture in the browser and uploads a new sibling through Foundry. Converting `maps/inn.webp` creates `maps/inn-<uuid>.ktx2` alongside the original.

The dialog reports the saved path and actual size. With **Use it in the current field** checked, a matching upload confirmation previews the KTX2 in the original tile field if it is still editable and unchanged. Editing away and back also keeps the conversion from filling that field. Use the tile’s **Save** action to keep the reference. Dismissing the tile keeps its original reference and leaves the new file available.

For a large map that the encoder processes in strips, the **Preset** menu starts on **Higher detail (UASTC)**. To reduce the stored file size, choose **Compact KTX2 (UASTC + Zstandard)** when it appears, then click **Convert**. Both choices keep the original resolution and the same image quality. Compact adds lossless compression, which can take longer and may still produce a larger file than the WebP.

Choose Compact separately for each conversion. Your saved preset for smaller images stays in effect the next time you open one. **Restore defaults** selects Higher detail for the current strip conversion and restores **Smaller file (ETC1S)** as the preset for smaller images.

[First conversion and acceptance checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md) · [Knowledge index](knowledge%20base/INDEX.md) · [Agent instructions](AGENTS.md)

## Project setup

The initial knowledge base was assembled from the generalized and module Foundry templates at `857beef8025b080d7ceac6293fe3f6b960037acb`. The knowledge base was upgraded to template revision `25bbaddf5cd894636197c36070f59967b39b3189` to keep its guidance in Git. Foundry reads this module from `Data/modules/ktx2-asset-compressor/`. Use the project settings for worktree setup and test-world details.
