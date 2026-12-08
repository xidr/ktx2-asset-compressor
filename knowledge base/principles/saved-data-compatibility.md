---
title: Saved data compatibility
created: 2026-12-03
updated: 2026-12-07
tags: [principles, architecture, persistence]
status: draft
---

# Saved data compatibility

Preserve the meaning of existing saved records and keep each legacy reader through its owning migration task. If a stored shape or its meaning changes, specify the version, how earlier records are read and who owns any migration. Persist the original subject and facts when a later operation needs them. Read mutable state again when the next operation depends on it.

For a persisted operation that can fail partway, define the authorized writer, exact original subjects, receipt and recovery. Preserve linked and unlinked actor identity where it determines who receives the write. [State and authority](../architecture/state-and-authority.md)

## Check

Use an existing saved record through its normal reader. Where applicable, check reload, changed live state, and recovery after partial success. Verify that the reader or migration preserves the recorded meaning and that a retry respects the persisted receipt.
