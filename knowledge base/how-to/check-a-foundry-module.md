---
title: "Check an enabled Foundry module"
created: 2026-12-07
updated: 2026-12-08
tags: [foundry, module, verification]
status: draft
---

# Check an enabled Foundry module

Choose the contribution described in the receiving module’s own package guide. Use [Run live Foundry checks](run-live-foundry-checks/run-live-foundry-checks.md) for session setup, permissions and reporting.

1. In the designated world, record the host system ID and version. Check the module's host requirements, identify the installed module build and match its ID to `module.json`. Confirm that this world has the module enabled and its required dependencies active.
2. Exercise the applicable case with the intended user role.

   | Case | Action and observation |
   |---|---|
   | Runtime contribution | Invoke a control, trigger a registered hook through a user action, or change a documented setting. Record the expected effect and what appeared or changed. For saved state, reopen the affected document or setting and check its value. |
   | Content-only contribution | Choose a pack declared in `module.json`. In the Compendium Packs directory, open that pack and a named entry directly from it. Check the expected document type and a recognizable field or piece of content. Record the pack and entry so the next tester can repeat the case. |

3. If the module promises a fallback for an absent optional package, repeat the affected case with that package disabled in the test world. If the change concerns disabling the module itself, check the documented outcome after deactivation. Restore the test configuration after these comparisons.

Record the host version, module build, role and observation in the feature or bug record using the [live-check result table](run-live-foundry-checks/run-live-foundry-checks.md#check-it-worked). Mark any unavailable host, build or fixture pending.
