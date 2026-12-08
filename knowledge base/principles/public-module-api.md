---
title: "Public package API"
updated: 2026-12-07
tags: [principles, architecture, api]
status: draft
---

# Public package API

When the package publishes an API, document how consumers discover it, when it is ready, and which actions or extensions it supports. Name the public entry point and its owner in the [Foundry integration record](../architecture/foundry-integration.md). Route each public action through the feature's ordinary workflow and permission checks.

Preserve documented arguments, results, errors and permissions. Give incompatible changes a versioned transition. For an extension, identify a concrete consumer and define how contributions combine and how failures surface.

## Check

Exercise the public entry point from a supported consumer. Compare the result and permissions with the ordinary workflow and check any documented composition or failure case.
