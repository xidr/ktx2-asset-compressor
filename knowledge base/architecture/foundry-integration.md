---
title: "Foundry integration"
created: 2026-12-07
updated: 2026-12-07
status: draft
tags: [architecture, template]
---

# Foundry integration

Trace each boundary from registration to the callback that does the work. Identify which behavior belongs to Foundry, the host system, this package, or an optional dependency.

| Entry or event | Registration and handler | Runtime assumptions | Observable result and verification |
|---|---|---|---|

For a system, useful starting points include document class registration, sheet actions and lifecycle hooks. For a module, look for hook registration, settings, controls, public APIs, and any host-specific adapters. Record dependencies and supported versions from the local manifest and code. Where behavior depends on startup order, multiple clients, or reload, include the relevant check.

[Package map](current-system-map.md) · [State and authority](state-and-authority.md)
