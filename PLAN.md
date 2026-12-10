# Measured encoding progress for large maps

Continue the established CLI workflow on task/strip-encoding-progress from 523851d. The worker knows how much UASTC data is encoded and assembled; the dialog owns the visible status.

1. For the large-map UASTC strip path, report completed compressed block bytes over the total planned block bytes of all requested mip levels. Count partial strips exactly. Begin at zero, update after real work, and present 100% only once the final band has completed. Keep notifications distinct from terminal encode replies and scoped to the active job and stage.
2. Present both determinate fill and visible localized whole percentage during large-map encoding. Keep single-pass indeterminate when the pinned encoder exposes no reliable counters. Preserve normal cancellation, upload transition, and existing optional-callback-free callers.
3. Exercise progress on real strips, enabled/disabled mipmaps, active job scope, cancellation and reset. Verify an actual 12,800-square conversion from the picker and its KTX2 hash against existing evidence. Run the package suite, document the behavior, and independently review the tested commit.
