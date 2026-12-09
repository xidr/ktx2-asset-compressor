---
title: Architecture delivery plan
created: 2026-12-07
updated: 2026-12-09
status: proposed
tags: [architecture, conversion]
---

# Architecture delivery plan

The first caller is an existing tile’s native texture picker on Foundry 14.371. The module currently ships a manifest and two language catalogs. The [tile workflow](diagrams/03-workflows/convert-one-webp.md) is agreed. The [builder contracts](diagrams/04-component-implementation/conversion-contracts.md) and delivery order are proposed.

| Order | Work and dependencies | Evidence the planner needs |
|---|---|---|
| 1 | Resolve destination creation for local User Data. Verify a supported exclusive operation under normal GM permissions and module-only installation. | Record the storage guarantee, plus sequential and concurrent collision checks using distinct bytes. A native 14.371 source trace already rules out relying on its ordinary local upload for exclusivity. |
| 2 | In parallel with the storage investigation, adapt the installed Dynamic Token Mask row precedent and native tile binding. Build the dialog, option persistence and worker against the agreed component ownership. Vendor a pinned Basis Universal build with its notices. Confirm preset defaults and preference scope with the maintainer. | Exercise each component’s inputs and failure results, both language catalogs, native views and rerenders, field identity, option persistence, and fixture encoding. |
| 3 | Integrate the confirmed upload operation, dialog progress and picker follow-up for the tile caller. Use the actual returned path and uploaded byte length. | Verify the source hash and sibling bytes, a larger valid output, duplicate submission, failures before and after upload, field use cleared, no target and original target closed. |
| 4 | Run the pilot on the operator-designated environment with isolated GM and player sessions. | Record deployed commit, build, world and system, role, action, expectation and observation. Save or dismiss the tile, reopen the scene and verify the persisted path, dimensions, orientation, transparency, player rendering and GM-only action. |

[Accepted ownership](component-boundaries.md) · [Architecture index](_overview.md)
