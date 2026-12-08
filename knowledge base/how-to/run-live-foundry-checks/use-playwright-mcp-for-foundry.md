---
title: Use Playwright MCP for Foundry checks
created: 2026-11-24
updated: 2026-12-07
tags: [how-to, foundry, playwright, validation]
status: draft
---

# Use Playwright MCP for Foundry checks

## When to use

Use Playwright MCP to drive a browser for a [live Foundry check](run-live-foundry-checks.md). Start with the world, deployed revision, fixture, roles, and expected behavior identified in that procedure.

## Steps

1. **Choose the connection.** Use the Playwright MCP actions exposed in the current client when they provide the session isolation and output location the case needs. For multiple roles, use a separate browser context or profile per role. Two tabs in one context share sign-in state.

2. **Connect through stdio when needed.** On the Foundry host, inspect the Playwright configuration with `codex mcp get playwright`. Use the configured command, Chromium arguments, and environment. For independent roles, start one MCP server process per role with `--isolated --output-dir <private-directory-outside-Data>`. Give each process its own output directory. Connect an MCP client to each process, send `initialize`, wait for the response, send `notifications/initialized`, then call `tools/list`. Use the returned schemas for `tools/call`. Keep the processes alive through the scenario.

3. **Join the world.** Set a repeatable viewport with `browser_resize` and open the join page with `browser_navigate`. Take a `browser_snapshot` and wait for the account selector. Use its current reference with `browser_select_option`, then use `browser_click` to join with the approved account. After `/game` loads, confirm the intended role and scene in each session.

4. **Inspect the relevant surface.** Use `browser_snapshot` for sheet fields, dialogs, warnings, and chat controls. Take a fresh snapshot after navigation or a UI change before acting on a control reference. For rendered canvas content, use `browser_take_screenshot` and inspect the image from the relevant role's session. Use `browser_console_messages` to inspect errors during the check.

5. **Record and close.** Record each role's action and observation using the [live-check reporting format](run-live-foundry-checks.md#check-it-worked). Close each test browser with `browser_close`, stop any fallback processes you started, and keep retained artifacts in the private output location.

## Check it worked

Use a concrete acceptance criterion from the receiving project. For a permission check, exercise the same control with each relevant role and record what each can see or change. For a visual change, capture the affected surface before and after the action. Record reload and rejoin separately when both are part of the case.

## If it goes wrong

- **The server is configured but browser actions are missing.** Check which actions the current client exposes. For stdio, confirm that initialization completes and `tools/list` returns the browser actions.
- **The join control is missing or a reference is stale.** Wait for the page or dialog to finish loading, take a fresh snapshot, and select the control from that snapshot.
- **A reload reaches the canvas but the intended scene does not return.** Record where navigation stopped and which observations are still pending.
