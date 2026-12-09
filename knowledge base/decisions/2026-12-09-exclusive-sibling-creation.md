---
title: Require exclusive sibling creation before shipping
date: 2026-12-09
status: replaced in part
replaced_by: "2026-12-09-operator-installed-sibling-writer.md"
replaced_part: "Module-only installation for automatic sibling creation"
tags: [architecture, storage, concurrency]
---

# Require exclusive sibling creation before shipping

The [UUID sibling decision](2026-12-09-uuid-sibling-native-upload.md) supersedes the exact-name and exclusive-creation requirements below.

## Context

Two GMs can convert the same WebP to the same sibling path. A live trial rejected one concurrent request and preserved the winner’s bytes. A source trace of Foundry 14.371 local User Data showed that the native upload checks existence and places the file in separate operations. [Storage evidence](../architecture/diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition)

## Decision

Require verified storage-side create-if-absent before shipping conversion. The supported operation must preserve an occupied destination, including under concurrent requests, and create the exact previewed sibling under normal GM permissions with module-only installation.

## Alternatives

Browsing before upload leaves a window for another writer. Disabling repeat submission in a dialog protects only that job. Either can improve the interface, but neither establishes exclusive creation. Repeated successful collision trials alone cannot establish the storage contract.

## Consequences

The roadmap planner must identify the operation and evidence for the guarantee at the write. Verify that an occupied sibling retains its bytes and that distinct concurrent payloads leave exactly the winning bytes. An ambiguous upload result leaves the field untouched and never triggers an automatic retry. If the operation cannot be verified under the agreed constraints, keep conversion unshipped and bring the issue back to the maintainer. [Planner handoff](../architecture/architecture-delivery-plan.md)
