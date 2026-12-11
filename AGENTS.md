# Agent instructions

Start at the [knowledge index](knowledge%20base/INDEX.md). Codex uses [the Codex workflow](CODEX.md). A delegated builder or reviewer follows its assignment in the supplied checkout.

## User-assigned role

The user chooses the role for each planner or architect chat. If the assignment is unclear, ask which role the user wants before starting either workflow.

- [Work as a planner](knowledge%20base/how-to/work-as-a-planner.md) when the user asks you to plan a feature.
- [Work as an architect](knowledge%20base/how-to/architecture/work-as-an-architect.md) when the user assigns architecture design, documentation, review, or a decision.

When a plan needs an architecture decision, the planner gives the user a prompt for a separate architect chat. The user brings the agreed decision back to the original planner chat and asks the planner to continue.

## What this is

- **Package** — KTX2 Asset Compressor is a standalone Foundry module. Its first planned action converts one static WebP from the File Picker. The [package map](knowledge%20base/architecture/current-system-map.md) records the manifest, dependencies and implementation status.
- **Delivery** — Foundry reads the `main` checkout at `Data/modules/ktx2-asset-compressor/`. Run `git rev-parse HEAD` there to identify the installed revision.
- **Test environment** — Foundry 14.371 is the first target. The operator will designate a world, host system and server URL for the GM and player checks before live testing. The module ID to enable there is `ktx2-asset-compressor`.

## Commands

| Task | Command or procedure |
|---|---|
| Set up a task checkout | From the module root, run `git worktree add -b task/<task-name> .worktree/<task-name> main`. Reuse an assigned checkout. |
| Start an architect chat | Run `python3 .codex/run-role.py architect '<architect brief>'` for Astra high. For an existing-behavior documentation chat, use `codex -m gpt-6.2-sol '<architect brief>'` from the checkout. |
| Launch a CLI builder | From the verified task checkout, run `python3 .codex/run-role.py builder-standard '<batch brief>'`, substituting the selected builder role. Include the absolute checkout, branch, approved steps and checks. |
| Launch a CLI reviewer | Run `python3 .codex/run-role.py reviewer-standard '<review brief>'` from the verified checkout, substituting the planner's [selected reviewer tier](CODEX.md#choose-the-review-tier). Include checkout, branch, base, tested commit, failure to investigate, affected callers and check results. Reviewer profiles run read-only. |
| Check package metadata | Run `python3 -m json.tool module.json`, then confirm each declared language file exists and defines the same keys. |
| Check knowledge notes | Run the embedded check in [Write notes](knowledge%20base/how-to/write-notes.md#check-it-worked) from the checkout root. |
| Run tests, lint or build | Install test tools with `npm ci` and `npx playwright install chromium --only-shell`. Run the picker browser checks with `npm test`. The module loads its ES modules directly. |
| Validate in Foundry | Use the [planned GM and player checks](knowledge%20base/architecture/diagrams/03-workflows/convert-one-webp.md#acceptance-checks) and [live-check procedure](knowledge%20base/how-to/run-live-foundry-checks/run-live-foundry-checks.md). |
| Verify delivery | [Commit and test](knowledge%20base/how-to/commit-and-test.md) |

## Hard rules

- Be concise when answering the user. Lead with the answer or outcome and include only the details the user needs to understand it, verify it, or decide what to do next.
- Apply the [accepted principles](knowledge%20base/principles/_overview.md) when
  planning, implementing, and reviewing. For runtime changes, start at the
  [architecture implementation index](knowledge%20base/architecture/_overview.md#task-index).
- Before presenting a finished feature plan, complete the
  [architecture checkpoint](knowledge%20base/how-to/architecture/run-the-architect.md#planning-checkpoint).
  Trace the normal entry points, the code that owns the behavior, and affected callers.
- Reuse the worktree assigned to the task at its existing path, including an
  IDE-managed worktree. If none is assigned, create `.worktree/<task-name>/`
  at the root of this project's main checkout. Verify the checkout root and
  branch before editing. Leave other tasks' worktrees alone.
- Keep credentials, private browser artifacts, and `PLAN.md` out of the delivered tree.
- For browser checks, identify the deployed revision and test environment.
  Record the role, action, expected result, observation, and reason for any
  pending step. Use isolated sessions when comparing roles.

## Knowledge base

Start at [the knowledge index](knowledge%20base/INDEX.md). Open the entries relevant
to the task. Search the vault, including fixed bugs, before concluding that a
decision, procedure, or symptom has never been recorded.

| Location | What belongs there | User approval required for changes? |
|---|---|---|
| `knowledge base/principles/` | Current wording, scope, and checks for accepted standing rules | **Yes** |
| `knowledge base/architecture/` | Current architecture diagrams, contracts, owners, callers, verified examples, and planned transitions | No |
| `knowledge base/topics/` | How each project area works: its purpose, key files, connections to other areas, and current state. Start with the area’s `_overview.md` when present. | No |
| `knowledge base/how-to/` | Repeatable procedures and their verification steps | **Yes** |
| `knowledge base/reference/` | Lookup material such as formats, paths, identifiers, and conventions | **Yes** |
| `knowledge base/decisions/` | Dated choices, alternatives, and reasoning | No |
| `knowledge base/features/` | The request, agreed behavior, implementation, and verification | No |
| `knowledge base/bugs/` | Open reports, with resolved reports under `fixed/` | No |
| `knowledge base/gotchas.md` | Foundry traps shared by systems and modules. The package guide links its specific gotchas when installed. | No |
| `knowledge base/templates/` | Starting points for new notes | **Yes** |
| `knowledge base/archive/` | Retired material retained for historical lookup | No |

Follow [Write notes](knowledge%20base/how-to/write-notes.md). Update the note that owns
the information and register it in the main index or its area overview. Use
relative Markdown links. Change `verified:` after checking the claim against
the implementation. Preserve earlier decision reasoning and link its successor.
