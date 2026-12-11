---
title: "Architecture"
created: 2026-12-07
updated: 2026-12-11
status: draft
tags: [architecture, template]
---

# Architecture

The module converts a static WebP from Tile Appearance or a native File Picker row. It encodes in the GM’s browser and saves a UUID-named KTX2 through Foundry upload. [Conversion workflow](diagrams/03-workflows/convert-one-webp.md) · [Component owners](component-boundaries.md) · [Original ownership decision](../decisions/2026-12-09-conversion-and-field-ownership.md) · [Component contracts](diagrams/04-component-implementation/conversion-contracts.md)

## Task index

| Reader's question | Start here |
|---|---|
| How does a GM convert the current Tile Appearance texture? | [Tile action, storage checks and field lifetime](foundry-integration.md#tile-appearance-action) · [Decision](../decisions/2026-12-11-tile-appearance-conversion.md) |
| How should a GM preview, transfer and confirm one large conversion? | [Dialog, transport, hints and acceptance checks](diagrams/04-component-implementation/conversion-preview-and-upload.md) · [Decision to retain UUID names](../decisions/2026-12-10-readable-names-require-exclusive-creation.md) · [Compact qualification and release gates](large-map-supercompression.md#qualification-and-release) |
| What changed for Compact, and when can file size be estimated? | [Routing and separate estimator design](compact-presets-and-size-estimates.md) · [Accepted preset and estimate decision](../decisions/2026-12-11-compact-default-and-size-estimate.md) |
| Which preset, size limits and device warning apply to this map? | [Current strip bounds](../decisions/2026-12-10-expanded-strip-bounds.md) · [Renderer advisory](../decisions/2026-12-10-full-resolution-strip-conversion.md) · [Encoder preflight and worker contract](diagrams/04-component-implementation/conversion-contracts.md#size-preflight-and-encoding) |
| Which picker conformance findings were fixed and how were they checked? | [WebP conversion architecture audit](2026-12-09-conversion-conformance-audit.md) |
| Which findings remain from the WebP conversion design review? | [WebP conversion design review](2026-12-09-webp-conversion-design-review.md) |
| What is this package and where does it meet Foundry or another package? | [Current system or module map](current-system-map.md) |
| Which component owns a behavior, and who calls it? | [Component boundaries](component-boundaries.md) |
| How does Foundry invoke this package? What does a host system supply? | [Foundry integration](foundry-integration.md) |
| How are inputs, calculations, choices, and outcomes connected? | [Rules and resolution](rules-and-resolution.md) |
| Who may act, and what is displayed or persisted? | [State and authority](state-and-authority.md) |
| What happens to existing data or integrations when a contract changes? | [Content and compatibility](content-and-compatibility.md) |
| What has been traced at a known revision? | [Baseline and evidence](migration-baseline.md) |
| What changes are proposed, and how will each caller be verified? | [Architecture delivery plan](architecture-delivery-plan.md) |

The [dialog close decision](../decisions/2026-12-09-closing-a-running-conversion.md) defines cancellation during encoding and completion after upload dispatch. The [field-lifetime decision](../decisions/2026-12-09-conversion-field-lifetime.md) records how standalone pickers and closed tile forms behave.

The [Compact decision](../decisions/2026-12-11-compact-default-and-size-estimate.md) defines first-use and restored values. The [original preference decision](../decisions/2026-12-09-conversion-options.md) defines storage scope. The [size decision](../decisions/2026-12-10-original-resolution-encoding.md) supersedes its unconditional preset availability for large files. The [full-resolution conversion decision](../decisions/2026-12-10-full-resolution-strip-conversion.md) replaces the live-rendering gate with a device-specific warning. The [current installation decision](../decisions/2026-12-09-restore-module-only-installation.md) restores module-only delivery and withdraws the deployment option in the [previous writer decision](../decisions/2026-12-09-operator-installed-sibling-writer.md). The [UUID sibling decision](../decisions/2026-12-09-uuid-sibling-native-upload.md) supersedes the [earlier exact-name and exclusive-creation requirements](../decisions/2026-12-09-exclusive-sibling-creation.md). It approves native upload to a previewed random sibling and accepts the residual collision risk.

## Diagrams

Follow a workflow to the component that delivers its contract. Level 4 shows how that component’s code produces the observable result. Add a page to the corresponding folder and link it from the level index and its parent. [Level 1 · System or module](diagrams/01-system/_overview.md) · [Level 2 · Subsystems](diagrams/02-subsystems/_overview.md) · [Level 3 · Workflows](diagrams/03-workflows/_overview.md) · [Level 4 · Component implementation](diagrams/04-component-implementation/_overview.md)

## Procedures

[Start an architect assignment](../how-to/architecture/work-as-an-architect.md) · [Run the planner checkpoint](../how-to/architecture/run-the-architect.md) · [Design](../how-to/architecture/design-a-new-architecture.md) · [Trace existing code](../how-to/architecture/document-existing-architecture.md) · [Review documentation](../how-to/architecture/review-architecture-documentation.md) · [Resolve a planner question](../how-to/architecture/resolve-a-planner-architecture-question.md)

## Verified starting points

The isolated native-upload checks and the Foundry 14.371 GM/player pilot passed. The three post-upload findings at `b05e061` are closed on the task branch. [Fixes and caller verification](2026-12-09-conversion-conformance-audit.md#fixes-and-caller-verification)

| Task or behavior | Status and revision | Entry points and owner | Evidence and gaps |
|---|---|---|---|
| Convert and preview a tile texture through either entry | Isolated GM/player sessions, `7d23d99`, Foundry 14.371 | Tile Appearance action and native File Picker row | Both entries previewed one matching sibling. Dismissal kept the original reference and **Save** persisted the KTX2 for both roles. [Tile trial](../features/convert-a-webp-from-the-file-picker.md#tile-appearance-verification-on-2026-12-11) |
| Fill a tile texture field and save | Live module pilot, `59dd000`, Foundry 14.371 | Tile appearance form, native file input and document sheet | The GM saved and dismissed separate tile edits. Both roles rendered the saved texture after reload. [Tile entry point](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point) · [Pilot results](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) |
| Create a local sibling under contention | Native source trace, Foundry 14.371 | Foundry upload and local User Data storage | [Storage assessment](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition). [Native upload integration](architecture-delivery-plan.md#native-upload-integration) records independent two-GM uploads on local User Data. |
