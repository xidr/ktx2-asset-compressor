---
title: Keep UUID output names until readable names can be created exclusively
date: 2026-12-10
status: accepted
tags: [architecture, conversion, file-picker, concurrency]
---

# Keep UUID output names until readable names can be created exclusively

## Context

Two GMs opening the same WebP in local User Data normally choose different UUIDs today. With a first-free naming rule they would routinely preview the same name. On Foundry 14.371, the server checks existence and later places the file. Both requests can pass the check, receive success and leave only one payload at the common path. Any tile pointing there would read the surviving bytes. A trial that rejected one request establishes the outcome of that trial. [Installed storage trace](../architecture/diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

## Decision

The maintainer chose to keep UUID naming until exclusive creation is available. Continue previewing a fresh same-folder UUID per conversion under the existing accepted collision policy. Do not ship readable names using browse plus ordinary upload. Changing the browser transport to measure bytes changes neither server permission checks nor placement semantics. [Current UUID contract](2026-12-09-uuid-sibling-native-upload.md)

## Alternatives

Previewing the first free name and checking again immediately before dispatch catches an intervening upload that is already visible. It still leaves a gap before placement. A browser lock or coordination between module clients cannot bind other sessions, other writers or the storage backend. An operator-installed writer would change the module-manager-only installation requirement.

## Consequences

Keep the source and all current references, including UUID references. There is no migration, rename, delete, redirect or background search through tiles. Measured upload, hints and encoder qualification can proceed independently.

Reopen readable naming when the supported backend, available through module installation alone, enforces absence at final publication for the signed-in GM. Require evidence of normal upload permissions, language-independent occupied and confirmed outcomes, and one complete winner under contention with distinct bytes. A preview is advisory even then. The [conditional workflow and collision checks](../architecture/diagrams/04-component-implementation/conversion-preview-and-upload.md#readable-names-after-exclusive-creation) specify how the GM consents to a changed name.
