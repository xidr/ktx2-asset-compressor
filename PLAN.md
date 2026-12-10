# Installed conversion audit fixes

Approved for three separately reviewed batches. Use separate CLI sessions for each Difficult builder and read-only reviewer. The planner owns Git writes and this plan. Only batch 1 is authorized to start. Report its tested commit, checks and review before batch 2.

- Checkout `/opt/foundry-dev/foundrydata/Data/modules/ktx2-asset-compressor/.worktree/conversion-audit-fixes`
- Branch `task/conversion-audit-fixes`, runtime base `b292cda`, Foundry 14.371
- Architecture evidence in `knowledge base/architecture/2026-12-10-installed-conversion-audit.md` at `7122ce1` on `task/architecture-conformance-b292cda`
- Follow the existing picker, dialog, upload and worker contracts, the reuse-existing-owners and regression-evidence principles, and the isolated delivery workflow.

1. Recheck the frozen source and directory at dispatch in `scripts/native-upload.mjs`. Show the regression first. Exercise the normal picker row and dialog through paused encoding, plus adapter controls, in `tests/conversion-job.test.mjs` and `tests/native-upload.test.mjs` or their existing fixtures. Cover stock and custom pickers with and without navigation, and a custom writable User Data root. Denied or unverifiable permission means zero requests and an untouched original field. An expressly authorized original destination after navigation receives exactly one dispatch with the captured source and directory. Preserve provider authority, live picker state and existing transport selection.
2. Reconcile decoded dimensions and orientation with inspection in `scripts/encoder-worker.js`, including its strip consumer as needed. Check an EXIF 6 rectangular WebP with four distinct corners at the cutoff (3,072 × 4,096 encoded, 4,096 × 3,072 displayed) with ETC1S and UASTC. Repeat above the cutoff on the strip route. Exercise applying and ignoring decoders, inspect output dimensions and corners, prevent double rotation, and stop on unsafe orientation with zero uploads or field changes. Cover the worker and normal dialog failure path.
3. Normalize undocumented bare false from a custom provider as unconfirmed in `scripts/native-upload.mjs`. Verify the dialog after a writer stores bytes then returns false. Show the frozen UUID path, one dispatch, zero retries, no new filename, refresh or field change. Verify authoritative denial and matching success separately. Only matching success may fill the original live field once when requested. The GM saves the parent tile normally.

For each batch reproduce the failure, run targeted regressions, then the full npm suite with the isolated Foundry fixture. Review the committed, tested diff. Record results and pending evidence. Move lasting evidence to owning notes and remove PLAN.md before delivery.

## Separate public-release qualification

Keep raw UASTC the local strip default and Compact selectable per conversion. Before public release compare the two shipped presets on the same representative 12,800 × 12,800 art with mipmaps off and on (1 and 14 levels). Require valid textures, equal blocks and rendered pixels at every mip, preserved alpha and seams, cancellation with zero uploads, and repeatable savings within agreed time and memory budgets. Verify full-size tile rendering after reload in independent GM and player sessions on capable GPUs using a module-manager install.
