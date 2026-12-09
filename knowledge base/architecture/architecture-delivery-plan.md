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
| 1 | Batch 5 investigated exact-name creation in local User Data on Foundry 14.371. No supported exclusive writer was found under normal GM permissions with module-only installation. | The [storage evidence](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) traces the public operations to the final write and records the limits of the earlier collision checks. |
| 2 | In parallel with the storage investigation, adapt the installed Dynamic Token Mask row precedent and native tile binding. Build the dialog, option persistence and worker against the agreed component ownership. Vendor a pinned Basis Universal build with its notices. Use the accepted defaults and per-GM, per-world preferences. | Exercise each component’s inputs and failure results, both language catalogs, native views and rerenders, field identity, option persistence, and fixture encoding. |
| 3 | **Blocked on a verified writer.** Integrate the confirmed upload operation, dialog progress and picker follow-up for the tile caller. Use the actual returned path and uploaded byte length. | Verify the source hash and sibling bytes, a larger valid output, duplicate submission, failures before and after upload, field use cleared, no target and original target closed. |
| 4 | **Depends on storage integration.** Run the pilot on the operator-designated environment with isolated GM and player sessions. | Record deployed commit, build, world and system, role, action, expectation and observation. Save or dismiss the tile, reopen the scene and verify the persisted path, dimensions, orientation, transparency, player rendering and GM-only action. |

## Storage integration is blocked

**Batch 5 result.** Foundry 14.371 permits a GM to upload KTX2 and rejects an occupied name it sees before placement. Its local writer then moves the file without requiring the destination still to be absent. The native trials preserved an occupied sibling and the winner’s bytes in one concurrent trial. The supported operations examined do not establish exclusive creation at the final write. Storage integration and the live pilot remain blocked under the accepted requirement. [Accepted requirement](../decisions/2026-12-09-exclusive-sibling-creation.md) · [Build-specific evidence and reopening criteria](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

**Independent work.** The roadmap may schedule native row controls and field-binding checks, per-GM preferences, the bundled worker and fixture encoding, and dialog progress and result handling using simulated upload outcomes. Exercise cancellation before upload dispatch and deferred close after dispatch using the [dialog acceptance checks](diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog). End-to-end writes and the GM/player conversion pilot depend on a verified writer.

**Maintainer choice if the constraints conflict.** The maintainer retained the requirements and the integration block. Investigate a supported Foundry operation or future build. To preserve automatic exact-name creation on this build, the maintainer could permit an additional host-side integration that performs exclusive publication and enforces the GM’s permissions. This would require host setup and separate verification. To preserve module-only installation and deliver conversion sooner, the maintainer could choose browser download and manual asset placement, giving up automatic sibling creation and field selection for that version. A generated filename reduces collision likelihood but still requires exclusive creation to guarantee preservation. The maintainer decides any scope change with the architect before the planner receives a revised contract.

## Bundled encoder qualification

The task branch pins the single-threaded WASM32 encoder from Basis Universal `v2_50` at `9bebe16726b3a61c8c213eeee3b7cffb462ef34e`. Its ETC1S and UASTC presets accept up to 12,582,912 source pixels. The [bundled encoder record](../../vendor/basis-universal/README.md) lists the upstream source, file hashes and notices.

The browser worker encoded a 64 × 32 WebP with opaque, semitransparent and transparent regions. All four combinations of preset and mipmap setting opened in the installed Foundry 14.371 KTX2 transcoder in an offline check. Each produced one level with mipmaps off and seven with mipmaps on. RGBA samples retained the expected orientation and alpha values, and all four outputs transcoded to BC7. The live GM/player pilot remains in the [tile workflow](diagrams/03-workflows/convert-one-webp.md#acceptance-checks).

## Open questions for the roadmap planner

Which world, host system and server URL will the operator designate for the isolated GM and player acceptance checks on 14.371 once storage integration can proceed?

[Accepted ownership](component-boundaries.md) · [Architecture index](_overview.md)
