# Codex workflow

Start with the [user-assigned role](AGENTS.md#user-assigned-role) and the [knowledge index](knowledge%20base/INDEX.md). The workflow below is for a user-assigned feature planner and its delegated builders and reviewers. Architects follow the architect guide linked from `AGENTS.md`. A read-only question or comparison can be answered directly.

## 1. Choose the execution mode

As the planner, ask once at the start of a new feature unless the user already chose an execution mode.

> Which workflow should I use for this feature?
> 1. CLI agents — separate Codex sessions for build and review, when a project launcher is configured.
> 2. Visible native agents — builder and reviewer child chats under this planner.

Wait for the choice before creating a worktree or launching agents. Keep it
for all batches, fixes, and reviews. On resume, recover it from the approved
plan or chat history.

## 2. Complete the architecture checkpoint

Inspect the affected code and the relevant entries in
`knowledge base/architecture/_overview.md` and `knowledge base/principles/_overview.md`.
Follow the normal entry points to the owner of the behavior. Check callers,
stored data, and existing tests where they affect the proposed change.

Give the user a short checkpoint report.

- **Draft approach** — what the user would see and how the change would work.
- **Existing implementation** — paths, owners, callers, and reusable behavior.
- **Architecture adjustment needed** — Yes or No, with the reason.

For **No**, wait for the user to say to continue, then prepare the finished plan.
For **Yes**, provide the completed architect prompt from
`knowledge base/how-to/architecture/run-the-architect.md`. The user settles the design in a
separate architect session and brings the recorded decision back. Use it in
the finished plan.

If a builder later discovers a shared-contract conflict, pause the affected
work and reopen this checkpoint with the new evidence.

## 3. Approve and record the plan

Present the requirements, numbered steps, acceptance checks, first batch, and
recommended builder tier. Ask for explicit approval of the plan and first batch.

| Tier | Use when |
|---|---|
| Routine | A local precedent and direct checks cover the change. |
| Standard | The change crosses components or needs investigation within known contracts. |
| Difficult | Correctness depends on design, migration, concurrency, or compatibility. |

After approval, inspect the chat's attached checkout and `git worktree list`.
Reuse the assigned worktree where it is. If it is detached, verify the base
revision and create the task branch in place. If no worktree is assigned,
run the following from the root of this project's main checkout, substituting
the task name and base branch:

    git worktree add -b task/<task-name> .worktree/<task-name>/ <base-branch>

Commit `PLAN.md` in the task worktree. Include the mode, checkout, branch, base
revision, requirements, applicable principles or architecture decision,
numbered steps, affected files, batch boundaries, and acceptance checks.
Run the applicable worktree setup from `AGENTS.md`.

## 4. Assign one batch

Use a fresh builder for each build or fix assignment. Give it the absolute
checkout path, exact branch, assigned plan steps, and applicable checks.

**CLI mode.** From the verified checkout, run the launcher in [Commands](AGENTS.md#commands) with the selected role and the assignment brief.

**Native mode.** Start a fresh child named `builder-routine`, `builder-standard`, or `builder-difficult` for implementation. After the commit, select `reviewer-routine`, `reviewer-standard`, or `reviewer-difficult` using the [review criteria](#choose-the-review-tier). Give either child the checkout, branch, and assignment. Verify its reported root and branch before work proceeds. Native reviewers follow read-only role instructions and inherit the parent session’s permissions. For enforced read-only native review, select read-only permissions on the parent turn before spawning the reviewer.

| Role | Default model and effort | CLI compaction | Assignment |
|---|---|---|---|
| Architect | GPT-6.2 Astra high | 128k | Decide ownership and shared contracts. Use Sol high to document existing behavior. |
| Planner | GPT-6.2 Sol high | 128k | Plan against known behavior. Start with Astra high when discovering the affected callers is the hard part. |
| Routine builder | GPT-6.2 Sol high | 128k | Follow a local precedent with direct checks. |
| Standard builder | GPT-6.2 Sol high | 128k | Implement across components within agreed contracts. |
| Difficult builder | GPT-6.2 Astra high | 80k | Handle design, compatibility, concurrency, migration, or partial failure. |
| Routine reviewer | GPT-6.2 Sol high | 128k | Check a local behavior against its precedent and regression coverage. |
| Standard reviewer | GPT-6.2 Sol high | 128k | Trace established contracts across affected components and callers. |
| Difficult reviewer | GPT-6.2 Astra high | 80k | Examine shared contracts, timing, persistent state, and recovery where they can break. |

The project default starts a planner on Sol high. For a planner investigating uncertain caller impact, start the chat with `codex -m gpt-6.2-astra`. Start an architect in a separate chat using the [architect command](AGENTS.md#commands). For architecture documentation, select Sol high in that chat. Native children inherit the planner's 128k compaction threshold. The legacy `reviewer` name remains available for existing briefs.

## 5. Build, verify, and review

**Builder.** Read `PLAN.md`, verify the checkout and branch, implement only the
assigned steps, and run the applicable checks from
`knowledge base/how-to/commit-and-test.md`. Leave the tested edits unstaged. Report
changed paths, commands, outcomes, and anything unverified. Bring an invalid
plan assumption or shared-contract conflict to the planner.

**Planner.** Inspect the paths, diff, and evidence. Stage the approved edits,
compare the staged diff with the tested changes, and commit the batch. Record
the resulting commit with the checks that cover it. The planner owns Git writes
and changes to `PLAN.md`.

### Choose the review tier

After committing each build or fix, the planner reads the batch diff and the check results. Use the revision immediately before this batch as its review base and compare it with the tested commit. Select the tier for the most consequential behavior the change could break. Choose independently of the builder tier and diff size. Record the tier and a one-sentence reason with the tested commit in `PLAN.md`. Include the failure to investigate, affected callers, base, tested commit, and check results in the review brief.

| Tier | What could break? |
|---|---|
| Routine | The effect is local, an established precedent applies, and a direct regression check exercises the changed behavior. |
| Standard | Several callers or components could disagree within an established contract. The reviewer must trace their entry points and verify evidence for each. |
| Difficult | A shared contract, event ordering, cancellation, compatibility, migration, or partial failure could produce an incorrect or persistent result. Even a small edit can warrant this tier, such as a late upload confirmation overwriting a newer field selection. |

If review uncovers a broader failure, the reviewer reports it to the planner. The planner reassesses the tier and assigns a fresh reviewer at the appropriate level.

**Reviewer.** Review the committed batch read-only, using its base revision,
covered steps, acceptance checks, applicable principles, and test evidence.
Report the failing behavior and file location for each finding. Identify any
acceptance check whose evidence is still missing.

Present the findings to the user. Record the fixes the user accepts in
`PLAN.md`, then assign a fresh builder and a fresh reviewer. Apply any locally documented review exception for Markdown-only batches.

## 6. Select checks and keep the evidence

Select checks from [Commit and test](knowledge%20base/how-to/commit-and-test.md) and run the project's commands from [the agent entry point](AGENTS.md#commands).
Apply every matching category in a mixed batch.

- **Implementation, rules, tests, packs, or shared tooling** — run targeted
  checks per step and the project's configured full suite before batch review. Add applicable lint,
  generated-data, and regression checks.
  - If applicable, ask the user about [live Foundry checks](knowledge%20base/how-to/run-live-foundry-checks/run-live-foundry-checks.md).
- **Markdown** — run the applicable content, link and index checks.
- **Codex role settings** — parse the actual TOML profiles, verify model,
  effort, and effective compaction, and exercise any configured CLI launcher's forwarding
  of those settings.
- **Live-only behavior** — use the authorized test environment. Record the
  deployed revision, role, action, observed outcome, and pending steps.

At rebase and deployment, reuse a passing result only when the covered files,
dependencies, and execution environment are equivalent. Rerun any check whose
inputs changed or whose evidence is missing.

## 7. Finish and deliver

1. The finish builder updates the owning knowledge notes. Record changed
   behavior in its topic or feature, design
   choices in decisions, and observations in the relevant verification record.
   Register new notes in their owning index. Append the Codex calibration row
   if calibration is enabled.
2. Propose additions or edits in approval-required areas to the user.
3. Move lasting requirements and reasoning out of `PLAN.md`, then remove it
   from the delivery tree. Return the changed paths to the planner.
4. The planner verifies and commits the finish changes, rebases onto
   `<base-branch>`, and checks the resulting revision using the evidence rule
   above. Preserve entries from both sides of knowledge-index conflicts.
5. Report what changed, what was verified, the tested revision, and anything
   pending. Request explicit merge approval.
6. After approval, follow `knowledge base/how-to/merge-a-task-branch.md` for the
   fast-forward and applicable deployment checks. Confirm the revision at each
   destination covered by the approval. The user pushes.
7. Before cleanup, verify that the chat has moved away from the task checkout.
   Release only the worktree and branch that belong to this task.
