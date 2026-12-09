---
title: Conversion and field ownership
date: 2026-12-09
status: accepted
tags: [architecture, file-picker, conversion]
---

# Conversion and field ownership

## Context

A GM may close a tile sheet while its WebP is being converted. Saving an asset and selecting it in a form have different outcomes and lifetimes.

## Decision

The dialog owns the conversion from submission through reporting. The picker adapter owns the exact row path, the originating field binding, and any attempt to fill that field after upload. Foundry owns asset storage and persists the document on normal parent-form save. [Level 1 boundary](../architecture/diagrams/01-system/webp-conversion.md) · [Component responsibilities](../architecture/component-boundaries.md)

## Alternatives

The original workflow sketch had the picker run encoding and upload. That would tie long-running work and reporting to a picker that can close. Giving the dialog direct access to form controls would duplicate the picker adapter’s knowledge of native selection and field lifetime.

## Consequences

The dialog can report the saved path and size even if the original field disappears. The picker must establish that it still has the original target before applying a result. The builder can test file creation and field application independently through the same tile workflow.
