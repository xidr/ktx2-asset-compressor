---
title: Allow an operator-installed writer for exact KTX2 siblings
date: 2026-12-09
status: replaced in part
replaced_by: "2026-12-09-restore-module-only-installation.md"
replaced_part: "Permission to install a separate host writer"
tags: [architecture, storage, permissions, concurrency]
---

# Allow an operator-installed writer for exact KTX2 siblings

The maintainer withdrew the host-installation option on 2026-12-09 and requires module-only installation. The decision below records the earlier rationale. [Current delivery plan](../architecture/architecture-delivery-plan.md#storage-integration-is-blocked)

The [UUID sibling decision](2026-12-09-uuid-sibling-native-upload.md) supersedes the exact-name and exclusive-creation requirements below.

## Context

The GM wants to convert a WebP from its native picker row and use the exact sibling on a tile. Batch 5 and its independent review at `1cee36b` found that Foundry 14.371 checks the destination before placing the file. The trial with one rejected upload cannot establish exclusivity at placement. [Storage evidence](../architecture/diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

## Decision

The operator may install and maintain a host-side writer alongside the module for Foundry 14.371 local User Data. This replaces the module-only installation clause of the [earlier decision](2026-12-09-exclusive-sibling-creation.md). An ordinary GM still converts in the browser. At each write, the host authenticates the Foundry world session, enforces GM status, Foundry upload permission and the permitted local destination, and publishes the complete KTX2 at the exact sibling path only if absent. The source WebP and any existing or winning sibling must survive.

Keep production **Convert** disabled until the writer’s authorization and atomic publication are verified for the target build and storage backend and the qualified writer is available. The module must never fall back to ordinary upload.

## Alternatives

Waiting for a future Foundry operation would retain module-only installation but defer the feature. Browser download would let the dialog confirm encoding and request a download, leaving placement and native selection to the GM. Best-effort native upload could replace another GM’s output. The maintainer chose additional host setup to preserve automatic exact naming and protection against replacement.

## Consequences

The operator owns writer installation and compatibility. The dialog owns encoding, cancellation and reporting. Only confirmation of this request’s exact sibling can reach the picker, which checks the original field, form and picker before selection. The GM saves the parent form normally. Existing assets and tile references require no migration. No writer has qualified at the decision baseline. [Qualification and pilot gates](../architecture/architecture-delivery-plan.md#storage-integration-is-blocked) · [Acceptance checks](../architecture/diagrams/03-workflows/convert-one-webp.md#automatic-writer-checks)
