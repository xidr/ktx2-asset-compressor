---
title: KTX2 Asset Compressor gotchas
created: 2026-12-08
updated: 2026-12-08
tags: [module, gotchas]
status: active
---

# KTX2 Asset Compressor gotchas

Project-specific observations belong here with the Foundry build, reproducing action and observed result. The first conversion is still planned. Its [acceptance checks](../../architecture/diagrams/03-workflows/convert-one-webp.md#acceptance-checks) list the cases to exercise.

## Foundry module integration

Choose the entries that match what the module ships. For behavior common to systems and modules, see [Shared Foundry gotchas](../../gotchas.md).

- **Babele translations keyed by name can collide within a pack.** This also applies to content-only modules. If a pack uses name-based mappings, check for duplicate keys across all entries that feed the pack. In the installed pack, open both entries involved in a collision using the target language and verify each has its intended text.
- **Host APIs and data may be unavailable at first use.** A host system can be installed before it initializes a lookup table, and its field paths can change between versions. For an integration that reads host data, exercise its first real lookup on each supported host version, including immediately after opening the world.
- **Item drops can discard module metadata.** Some host systems rebuild an item from their own fields when it is dropped on an actor. If the module attaches flags, drop an actual pack item onto an actor, reopen the created item and check its flags. If the module restores metadata, verify that a later refresh preserves the user's edits.
