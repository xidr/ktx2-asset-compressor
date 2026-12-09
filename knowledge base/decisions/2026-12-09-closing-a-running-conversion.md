---
title: Closing a running conversion dialog
date: 2026-12-09
status: accepted
tags: [architecture, conversion, file-picker]
---

# Closing a running conversion dialog

## Context

The dialog owns the conversion job. During encoding the worker holds the result in the GM’s browser. After upload dispatch, the storage service may create the sibling even if the GM closes the dialog.

## Decision

Closing during encoding cancels the job. The dialog terminates the worker, releases buffers, ignores late replies and tells the GM the conversion was canceled before upload. Once the job dispatches upload, a close attempt keeps the dialog open and shows “Finishing upload.” The dialog owns completion, cleanup and the final report. The picker still owns optional selection in the original field.

## Alternatives

Deferring close during both stages would make the GM wait for unwanted encoding. Dismissing the dialog during upload would require another owner to receive the outcome and report it to the GM.

## Consequences

The job must resolve a close racing upload dispatch exactly once. Cancellation leaves the files and field untouched. After dispatch, the dialog reports confirmed creation, rejection or an unconfirmed outcome before allowing normal close. Only confirmed creation can trigger picker follow-up. Storage integration remains blocked pending a verified exclusive writer. [Tile acceptance checks](../architecture/diagrams/03-workflows/convert-one-webp.md#closing-a-running-dialog) · [Storage integration block](../architecture/architecture-delivery-plan.md#storage-integration-is-blocked)
