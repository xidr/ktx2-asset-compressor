---
title: "Deploy to live"
updated: 2026-12-08
tags: [foundry, deploy]
status: draft
---

# Deploy to live

Use the deployment method, installed location and server base URL recorded in the receiving package’s `AGENTS.md` under **What this is**. Identify the package from its manifest. In a standard Foundry data layout the corresponding paths are:

| Manifest | Installed directory | URL path under the server base URL |
|---|---|---|
| `system.json` | `Data/systems/<id>/` | `systems/<id>/` |
| `module.json` | `Data/modules/<id>/` | `modules/<id>/` |

1. Confirm the target and approved revision or artifact. Inspect the changed files and identify any local edits in the destination. If the update changes installed packs, coordinate with the operator to close worlds using those packs before replacing them. Preserve a backup and inspect a copy for local document changes before replacing pack data.
2. If Foundry serves a Git checkout, use the [approved fast-forward procedure](merge-a-task-branch.md). If it loads a release artifact, use the project’s documented build and installation steps. Record the installed revision or artifact identifier.
3. Coordinate any necessary world relaunch or client reload with the operator, including GM clients for cross-client behavior. Verify the served manifest or changed file under the package URL against the tested build. When Foundry is offline, check the installed files and mark runtime verification pending.
4. Perform the applicable [live Foundry checks](run-live-foundry-checks/run-live-foundry-checks.md) in the designated test world and record the result.
