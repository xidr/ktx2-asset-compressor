# Conversion workflow on Foundry 14.371

CLI builders and independent review. Checkout .worktree/conversion-workflow on task/conversion-workflow. Baseline 8801ee0, architecture 9654bf0. Apply the accepted project principles and the architecture notes conversion-preview-and-upload.md and large-map-supercompression.md with their verification tables.

1. Implement byte-measured authenticated XHR for the stock picker, delegate custom uploads, disclose indeterminate progress. Retain the UUID, one request, caller identity, field/live sheet boundaries and normal tile save. Verify slow transfer, stall and recovery, body completion, delayed acknowledgement, dismissal and loss, including the native Foundry endpoint. Test and review.
2. Independently implement localized accessible one-second settings hints, including unavailable presets. Test keyboard, pointer, Escape, timing and accessibility. Test and review.
3. Build the per-mip streaming Zstandard experiment for the browser worker. Compare raw and compact on identical maps/levels for bytes, time, memory, decoded quality, orientation, alpha and strip boundaries with the full-size mip-off/on cases. Document experimental results separately from release status; do not enable compact until all gates pass. Live GM and player rendering on suitable hardware plus accepted budgets are release requirements.
4. Defer readable names pending a supported exclusive writer with authorization and integrity evidence for occupied targets and concurrent GMs with distinct payloads. A replacement preview requires explicit consent.
