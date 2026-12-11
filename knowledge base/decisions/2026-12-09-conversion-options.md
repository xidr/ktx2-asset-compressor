---
title: Conversion presets and preference scope
date: 2026-12-09
status: replaced in part
replaced_by: "2026-12-11-compact-default-and-size-estimate.md"
replaced_part: "First-use and restored preset, menu choices and the effective strip preset. Preference scope, deliberate edits and checkbox defaults still apply."
tags: [architecture, encoder, preferences]
---

# Conversion presets and preference scope

The [original routing decision](2026-12-10-original-resolution-encoding.md) introduced per-file overrides. The [Compact decision](2026-12-11-compact-default-and-size-estimate.md) updates the preset vocabulary and defaults.

## Context

A GM may prioritize size for one asset and detail for another. Maps also appear at different zoom levels. The conversion dialog needs reproducible first-use and restore values.

## Decision

Default to **Smaller file** (ETC1S). Offer **Higher detail** (UASTC). Enable mipmaps initially and allow them to be turned off with either preset. **Use it in the current field** starts checked. Save each deliberate edit immediately for this GM in this world, including edits made before closing without converting. **Restore defaults** displays and persists all three original choices.

## Alternatives

UASTC prioritizes detail and can produce larger assets. Omitting mipmaps avoids storing lower-resolution levels. Both remain available per conversion. World-wide settings would couple different GMs’ choices, and browser-local settings would tie those choices to one browser.

## Consequences

The dialog snapshots the choices on Convert. The worker maps the snapshot to encoder settings. Verify each preset and mipmap combination by inspecting the output. Verify independent preferences across GMs and worlds. The field’s temporary availability does not change the stored preference. [Builder contracts](../architecture/diagrams/04-component-implementation/conversion-contracts.md)
