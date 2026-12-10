---
title: Save a previewed UUID sibling through native upload
date: 2026-12-09
status: accepted
tags: [architecture, storage, file-picker, concurrency]
---

# Save a previewed UUID sibling through native upload

## Context

The full workflow must ship through Foundry’s module manager alone. On 14.371 local User Data, native upload checks existence before placing the file. The earlier concurrent trial observed one rejection. Neither the API nor the final placement enforces exclusive creation. [Storage trace and observations](../architecture/diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

## Decision

The maintainer approved both a different filename and the residual risk of replacement. When a GM opens a conversion, generate one fresh cryptographically random UUID and preview the full path in the source directory. For `maps/inn.webp`, the target is `maps/inn-<uuid>.ktx2`. Keep that destination fixed through option edits, encoding and upload. Each new conversion gets its own UUID. Read the original WebP and submit the KTX2 once to Foundry’s native FilePicker upload as the signed-in GM.

A successful native reply identifying the previewed path confirms that Foundry acknowledged this upload there. It cannot certify exclusive creation or whose bytes remain after a conflicting write. The dialog owns the result and byte count. Only a matching confirmation may reach the picker for optional application to its original live form and field. The GM saves the parent form normally.

## Alternatives

Keeping exact naming and atomic creation would defer delivery on this backend. The withdrawn host writer required a separate installation. Manual download would leave placement and selection to the GM. Using native upload with a fixed basename would routinely target the same file when two GMs convert the same source. [Module-only installation](2026-12-09-restore-module-only-installation.md)

## Consequences

The maintainer subsequently considered readable numbered names and retained this UUID policy pending support for exclusive creation. [Readable naming decision](2026-12-10-readable-names-require-exclusive-creation.md)

Two GMs normally preview different destinations and can both save, even with different encoder settings. With two successful replies each dialog reports its own path and size. An existing plain `inn.ktx2` and the WebP are never upload targets. Existing assets, references and preferences require no migration.

If the generated name is already occupied when Foundry checks, native upload rejects it. Report the available reason, leave the field alone and stop there. If both requests happen to use the same UUID and both pass the existence check before placement, both may receive success for the same path and one payload may replace the other. Both fields could then refer to that one path. The module makes no second attempt under a different name.

Cancellation before dispatch sends zero uploads. After dispatch the dialog stays open to report the outcome. A missing, ambiguous or mismatched reply leaves the field untouched and triggers zero retries, even if a listing later contains the name. [Native upload acceptance checks](../architecture/diagrams/03-workflows/convert-one-webp.md#native-upload-checks)
