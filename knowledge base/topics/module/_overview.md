---
title: "KTX2 Asset Compressor module guide"
created: 2026-12-07
updated: 2026-12-08
tags: [foundry, module, template]
status: active
---

# KTX2 Asset Compressor module guide

The [package map](../../architecture/current-system-map.md) records the manifest, supported host and current scaffold. Begin implementation planning with [Convert one WebP to KTX2](../../architecture/diagrams/03-workflows/convert-one-webp.md). Use the [module smoke checklist](../../how-to/check-a-foundry-module.md) when exercising the result in Foundry.

[Module-specific gotchas](gotchas.md) · [Project settings](../../../AGENTS.md#what-this-is)

## Handbook access from a worktree

The installed module index reaches the shared handbook at `../../knowledge-base/INDEX.md`. Task checkouts under `.worktree/` use a local sibling alias so that the same tracked link resolves. On a new machine, run the following once from the module’s main checkout.

```bash
mkdir -p .worktree
test -f ../knowledge-base/INDEX.md && {
  test .worktree/knowledge-base -ef ../knowledge-base ||
    ln -sT ../../knowledge-base .worktree/knowledge-base
}
```

Open the handbook from the [local index](../../INDEX.md) in both checkouts. Module architecture, features, decisions and project-specific evidence live in this repository.
