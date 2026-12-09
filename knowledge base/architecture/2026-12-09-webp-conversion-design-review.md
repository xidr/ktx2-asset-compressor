---
title: WebP conversion design review
created: 2026-12-09
updated: 2026-12-09
status: closed
tags: [architecture, review, file-picker, ktx2]
---

# WebP conversion design review

Reviewed `task/architecture-webp-conversion` at `1a192629c3a3acc1acb21f3d064f67be0e72644c`. Levels 1–3 follow the same tile from the GM’s picker action to the texture a player sees. All four diagrams rendered. The workflow distinguishes the observed native Foundry 14.371 behavior from the planned module behavior. The review at `4654a41` recorded the four findings below. All four architecture findings are closed. At review time storage integration was blocked pending a verified exclusive writer. The later [UUID sibling decision](../decisions/2026-12-09-uuid-sibling-native-upload.md) changes that requirement.

## High · Exclusive sibling creation blocks storage integration

The ordinary local upload checks whether the destination exists and places the file in separate operations. One concurrent trial preserved the winner’s bytes. That result leaves the guarantee for two simultaneous GM conversions unresolved. The delivery plan currently leaves the choice of operation with the planner. [Storage evidence](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) · [Planner handoff](architecture-delivery-plan.md#open-questions-for-the-roadmap-planner)

**Close when** the delivery plan explicitly marks storage integration blocked pending evidence of a supported exclusive write for the exact sibling path, under GM permissions with module-only installation. Identify the investigation and the picker, preference, and encoder work that can proceed independently. If the required guarantee cannot be established, give the user the evidence and a question to take to the architect about which constraint can change. The user carries the agreed decision back to the planner.

**Status · Closed for architecture.** At closure, the delivery plan blocked writer integration and the pilot, specified the proof required, and separated the independent work. The maintainer owns any change to the storage or installation constraints. [Integration block, evidence and alternatives](architecture-delivery-plan.md#storage-integration-is-blocked)

## Medium · Level 4 needs a trace inside one component

The Level 4 diagram follows the Convert button through encoding, upload, picker refresh, and reporting. A builder looking up how the picker prevents a saved path from being applied to the wrong tile must reconstruct the guard from the surrounding text. [Level 4 conversion result](diagrams/04-component-implementation/conversion-contracts.md#conversion-result) · [Parent tile workflow](diagrams/03-workflows/convert-one-webp.md#native-tile-entry-point)

**Close when** a diagram labeled **Proposed** traces one call from Level 3 through its owner. For field application, show the confirmed path and captured binding, the field-use choice, the original field/form/picker identity check, native selection, and the outcome returned to the dialog independently of listing refresh. A reader should be able to trace both a live original field and a closed original field while a second tile is open.

**Status · Closed.** The revised diagram rendered successfully. From the confirmed path, follow either an applied selection after a refresh error or an unavailable field after a successful refresh when tile A closes and tile B remains open. Both outcomes return to the dialog. [Proposed picker trace](diagrams/04-component-implementation/conversion-contracts.md#applying-a-confirmed-path-in-the-picker)

## Medium · Closing a running conversion dialog has no defined outcome

The dialog owns the job and final report. The workflow covers closing the dialog before Convert and losing the tile sheet during conversion. It leaves open what the GM sees if they close the conversion dialog itself during encoding or while the upload is in flight. [Component ownership](component-boundaries.md) · [Observable branches](diagrams/03-workflows/convert-one-webp.md#branches-the-gm-can-observe)

**Close when** the architect and maintainer settle whether the dialog can close while busy. Record the visible response to a close attempt during encoding and during upload. If the dialog can disappear, identify who owns completion, worker cleanup, and delivery of the final result. Add an acceptance case for closing during an in-flight upload that checks the file and field outcomes and the message the GM receives.

**Status · Closed.** The maintainer approved cancellation during encoding and keeping the dialog open after upload dispatch. The finalized checks cover file, field, cleanup and reporting outcomes, including a close racing the worker reply. [Accepted decision](../decisions/2026-12-09-closing-a-running-conversion.md) · [Acceptance checks](diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog)

## Medium · Three architecture index routes end at template tables

The task index sends readers to subject pages for authority, Foundry integration, and baseline evidence. Those tables are empty even though the tile workflow already records the relevant owners and observations. [State and authority](state-and-authority.md) · [Foundry integration](foundry-integration.md) · [Baseline and evidence](migration-baseline.md)

**Close when** a reader starting at the [architecture task index](_overview.md#task-index) can follow those three routes to answer who may create the file and persist the tile reference, how the native picker reaches the tile field, and what the GM/player trial actually verified. Add short entries that point to the owning contract or dated observation. Keep the pending module checks identifiable.

**Status · Closed.** The three task-index routes now identify the storage and document writers, trace the native picker callback to the original tile field, and link the dated GM/player observations alongside pending module checks. [State and authority](state-and-authority.md) · [Foundry integration](foundry-integration.md) · [Baseline and evidence](migration-baseline.md)
