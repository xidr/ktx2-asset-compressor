---
title: "Content and compatibility"
created: 2026-12-07
updated: 2026-12-08
status: draft
tags: [architecture, template]
---

# Content and compatibility

Inventory data or interfaces that must keep their meaning across versions. Include the families the package actually owns or consumes, such as document fields, flags, settings, compendium identities, stored chat results, and external APIs.

| Record or interface | Owner and stable identity | Producers and consumers | Older shape or supported host | Compatibility check |
|---|---|---|---|---|

For an older shape, trace how a current reader interprets it. For a module consuming a system API, record the supported API version and observed fallback if one is promised. Link a required transition to the [delivery plan](architecture-delivery-plan.md).

[Component implementation](diagrams/04-component-implementation/_overview.md) · [Baseline and evidence](migration-baseline.md)
