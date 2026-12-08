---
title: Run live Foundry checks
created: 2026-12-07
updated: 2026-12-08
tags: [how-to, foundry, validation]
status: draft
---

# Run live Foundry checks

## When to use

Use a live check when an acceptance criterion depends on a running Foundry world. Examples include which controls a player can use, what another client sees in chat, how a template appears on the canvas, which actor receives an update, and whether a result survives a reload.

Choose a case from the receiving project's smoke checklist or the feature's acceptance criteria. For browser automation, also use [Playwright MCP for Foundry checks](use-playwright-mcp-for-foundry.md).

## Steps

1. **Identify the build.** Read the test world and deployment details from **What this is** in the receiving package’s `AGENTS.md`. Match the installed package ID and version to its manifest and record the deployed revision or build identifier. For a system, confirm the world runs that system. For a module, confirm the host system is supported and the module is enabled in that world. If the intended build is unavailable, record the available build and mark the check pending.

2. **Prepare the case.** Identify the action, the expected result, and the starting state needed to tell whether it worked. Use a disposable scene, document or other fixture when the action changes game state. Record relevant starting values such as a setting, a document field or the user's permissions.

3. **Join with the required roles.** Use an approved account for each role the case needs. For a cross-client check, use independent sessions and confirm the scene and permissions in each. If the action depends on active-GM automation, confirm that the active GM is connected and has loaded the tested build. [Deployment and client reloads](../deploy-to-live.md)

4. **Exercise the normal entry point.** Perform the action through the sheet, chat card, macro, or canvas control named in the case. Observe what the initiating client sees and what each affected client sees. For a state change, read the resulting value from the affected document, setting or control. Watch the browser console throughout the check. During a manual run, open it with F12. Record any red error as a failure.

5. **Check persistence when required.** If the acceptance criterion includes a browser reload, player rejoin, or return to a scene, perform each required transition separately. Confirm the intended scene and inspect the same fixture or visible result after each transition.

## Check it worked

Record the tested revision, world, and fixture once in the relevant feature or bug record. Give each role and action its own result.

| Role and action | Expected | Observed | Result |
|---|---|---|---|
| <role and action> | <visible behavior or state change> | <what appeared, value before and after, or last step reached> | Pass / Fail / Pending — <reason> |

## If it goes wrong

- If the required build, world, role, or fixture is unavailable, mark the affected step **Pending** and give the reason.
- If the action produces a result that contradicts the expectation, mark it **Fail** and record what happened.
- If a later step is blocked, preserve earlier observations. A player rejoin and a browser reload can have different outcomes.
- Keep credentials and private account identifiers out of reports. Store raw screenshots, traces, and browser profiles outside the repository and Foundry `Data/`.
