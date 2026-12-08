---
title: "State and authority"
created: 2026-12-07
updated: 2026-12-07
status: draft
tags: [architecture, template]
---

# State and authority

For each stateful workflow, identify the requesting role, the client allowed to act, and the state it can change. Include client-local state when it explains differences between what users see.

| Action and requester | Reader and permitted writer | Storage or lifetime | Visibility to other roles | Retry, reload and evidence |
|---|---|---|---|---|

Examples to investigate include a system updating an actor document and a module drawing a per-user overlay. Establish whether the effect persists, whether permissions are checked at the write, and whether a second client can repeat the action. Base each claim on the receiving package.

[Foundry integration](foundry-integration.md) · [Workflow diagrams](diagrams/03-workflows/_overview.md)
