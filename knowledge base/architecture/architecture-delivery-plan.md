---
title: Architecture delivery plan
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, conversion]
---

# Architecture delivery plan

The first caller is an existing tile’s native texture picker on Foundry 14.371. The installed scaffold at `ca76430` contains a manifest and two language catalogs. The [feature record](../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) tracks implementation on the task branch. The [tile workflow](diagrams/03-workflows/convert-one-webp.md) and [builder contracts](diagrams/04-component-implementation/conversion-contracts.md) define the remaining delivery checks.

| Order | Work and dependencies | Evidence the planner needs |
|---|---|---|
| 1 | Use the reviewed picker, preferences, worker and dialog from batches 1–4. Batch 5 ruled out ordinary native upload as the exclusive writer. | Browser fixtures verified the conversion job with simulated storage. [Feature evidence](../features/convert-a-webp-from-the-file-picker.md#implementation-and-evidence) |
| 2 | Qualify an operator-installed writer on 14.371 local User Data. Identify its installation, version, session/permission integration, and final storage operation. | Record the authorization and exclusive-publication evidence below. |
| 3 | After qualification, integrate that writer with the dialog’s upload adapter. Keep Convert disabled wherever the qualified writer is unavailable. | Pass the [automatic writer checks](diagrams/03-workflows/convert-one-webp.md#automatic-writer-checks) and [dialog close checks](diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog) through the integrated path. |
| 4 | After integration passes, run the tile pilot on the operator-designated world, system and server URL with the module and qualified writer installed. | Record module and writer revisions, backend and Foundry build. Use isolated GM/player sessions to verify field use, normal save or dismissal, reload, rendering and GM-only controls. |

## Storage integration is blocked

**Writer qualification can start.** Batch 5 found no qualifying module-only operation. The maintainer approved additional host setup. Production Convert stays disabled pending verification of both requirements on the actual writer and local backend. [Accepted writer decision](../decisions/2026-12-09-operator-installed-sibling-writer.md) · [Native storage evidence](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

- **Authority at the host.** Trace the write to the authenticated world session, GM role, Foundry’s `FILES_UPLOAD` permission and permitted local directory. Verify the writer constrains the resolved destination to the exact KTX2 sibling of the source. Demonstrate success as an ordinary authorized GM and denial without a write for missing session, disallowed role, missing upload authority or disallowed destination.
- **Exclusivity at publication.** Identify the final storage operation, its documented guarantees and its implementation on the target filesystem. It must publish complete bytes only at an absent name and preserve an occupied name under contention. Verify source and destination hashes for an occupied sibling, and one confirmed winner with matching bytes from two GMs sending distinct payloads to one unused name. The earlier native collision trials supply observations only.

**Pilot entry.** Require the qualified writer, passing integrated checks for cancellation, rejection, confirmation, lost replies and field lifetime, and a designated 14.371 environment. Qualification or simulated upload tests alone do not enable the pilot.

## Bundled encoder qualification

The task branch pins the single-threaded WASM32 encoder from Basis Universal `v2_50` at `9bebe16726b3a61c8c213eeee3b7cffb462ef34e`. Its ETC1S and UASTC presets accept up to 12,582,912 source pixels. The [bundled encoder record](../../vendor/basis-universal/README.md) lists the upstream source, file hashes and notices.

The browser worker encoded a 64 × 32 WebP with opaque, semitransparent and transparent regions. All four combinations of preset and mipmap setting opened in the installed Foundry 14.371 KTX2 transcoder in an offline check. Each produced one level with mipmaps off and seven with mipmaps on. RGBA samples retained the expected orientation and alpha values, and all four outputs transcoded to BC7. The live GM/player pilot remains in the [tile workflow](diagrams/03-workflows/convert-one-webp.md#acceptance-checks).

## Open questions for the roadmap planner

1. Which writer version, session integration and local filesystem will the operator support, and what evidence qualifies that combination?
2. Which world, host system and server URL will the operator designate for the isolated GM and player checks after integration passes?

[Accepted ownership](component-boundaries.md) · [Architecture index](_overview.md)
