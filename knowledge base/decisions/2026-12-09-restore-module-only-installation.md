---
title: Require module-only installation for WebP conversion
date: 2026-12-09
status: replaced in part
replaced_by: "2026-12-09-uuid-sibling-native-upload.md"
replaced_part: "The pending exact-name and exclusive-creation conditions. Module-only installation still applies."
tags: [architecture, storage, deployment]
---

# Require module-only installation for WebP conversion

## Context

The host writer candidate required operator installation outside the Foundry package. It was reviewed offline and its deployment was withdrawn before installation.

## Decision

The maintainer requires the entire feature to work after installing and enabling the Foundry module alone.

## Alternatives

The [operator-installed writer option](2026-12-09-operator-installed-sibling-writer.md) used a server-side filesystem operation to claim the exact sibling path. Its installation requirements exclude it from the release plan.

## Consequences

The existing exact-name and exclusive-creation requirements still apply. The automatic storage step on 14.371 remains open. Any proposal to change output naming or collision guarantees needs a separate decision. [Delivery plan and evidence](../architecture/architecture-delivery-plan.md#storage-integration-is-blocked)
