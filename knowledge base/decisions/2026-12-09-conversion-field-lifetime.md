---
title: Conversion when the originating field is unavailable
date: 2026-12-09
status: accepted
tags: [architecture, file-picker, conversion]
---

# Conversion when the originating field is unavailable

## Context

A GM can open a standalone picker, or close the originating tile sheet while its WebP is being converted. Field selection is optional. The conversion can still produce a useful sibling asset.

## Decision

With no identifiable target at open, disable the field option, explain why and retain the saved preference. If the original target closes while conversion runs, finish saving and report the saved path and actual size. If field use was requested, also report that the original field is unavailable. Leave any other open form alone. [Accepted workflow](../architecture/diagrams/03-workflows/convert-one-webp.md)

## Alternatives

Requiring a live form throughout would prevent a standalone conversion and discard useful work when a form closes. Applying the path to the currently focused field could edit a different tile.

## Consequences

The picker verifies the original binding at application time. A successful upload remains successful if the field is gone. Builders must exercise both a standalone picker and two open tile sheets. [Ownership decision](2026-12-09-conversion-and-field-ownership.md)
