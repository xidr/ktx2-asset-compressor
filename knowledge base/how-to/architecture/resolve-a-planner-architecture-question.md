---
title: Resolve a planner’s architecture question
created: 2026-12-07
updated: 2026-12-08
tags: [procedure, architecture, planning, handoff]
status: draft
---

# Resolve a planner’s architecture question

## When to use

Use this procedure in the architect session when the user brings a question from the [planner’s architecture checkpoint](run-the-architect.md#planning-checkpoint). The planner needs a decision about a missing contract, a change of owner, or conflicting caller requirements before finishing the feature plan.

## Steps

1. **Restate the decision.** Read the planner’s requested behavior, draft approach, revision, known callers, and evidence. Express the unresolved question in one sentence. For example, “When a user reopens a saved result, which component decides what that user may see?”

2. **Verify the premise.** Locate the owning note in the [architecture task index](../../architecture/_overview.md#task-index) and trace the named callers. Search for additional entry points that share the contract. Identify where the paths genuinely differ and what each caller needs to remain compatible.

3. **Determine whether the existing contract answers the question.** If it does, cite the contract and explain its application to each affected caller. If it leaves a gap, recommend the smallest change that settles ownership and caller obligations across the agreed scope.

4. **Settle the choice with the user.** Explain any material consequences for saved data, integrations, permissions, timing, or migration. Identify a verification case for each affected path. Ask the user to resolve open choices before recording the decision as approved.

5. **Record and return the decision.** For a new or changed contract, update the owning architecture note and implementation index in the assigned worktree. If the existing contract resolves the question, point to its exact section. Fill in the return message below. Give it to the user to paste into the original planner chat.

## Return message

> **Decision:** <agreed owner and contract, with the reason>
>
> **Use in this feature:** <how the feature reaches the owner and uses its result>
>
> **Affected scope:** <callers, entry points, and intentional differences>
>
> **Migration and compatibility:** <required changes to callers or saved data, or why existing data already satisfies the contract>
>
> **Verification:** <test or live check for each affected path; identify evidence already available and checks still pending>
>
> **Recorded at:** <worktree path, note and section, branch or revision, and what was confirmed or changed>
>
> Continue planning with this decision.

## Check it worked

A planner in a separate session can locate the decision, use it to revise the affected steps, and write acceptance checks without reconstructing the architect conversation. The user approves the finished feature plan separately.

## If it goes wrong

If the evidence contradicts the planner’s premise, show the caller or stored record that changes the question. If a material choice remains open, return that choice and its consequences to the user before issuing a final handoff.
