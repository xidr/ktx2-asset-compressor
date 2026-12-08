---
title: Document an existing architecture
created: 2026-12-07
updated: 2026-12-08
tags: [procedure, architecture, documentation]
status: draft
---

# Document an existing architecture

## When to use

Use this procedure when a codebase, subsystem, or workflow exists and its architecture documentation is missing or incomplete. The output is a map of behavior that can be traced at a named revision.

## Steps

1. **Pin the baseline.** Record the repository revision and the scope of the work. Identify the package from `system.json` or `module.json` and record the Foundry and host-system versions relevant to the trace. [Implementation baseline](../../architecture/migration-baseline.md)

2. **Inventory the entry points.** Find where users, Foundry, modules, or offline tools invoke the package. Begin with registrations, hooks, sheets, macros, public APIs, or tool commands as appropriate. Use these to establish the Level 1 map and a list of subsystems to investigate. [Architecture levels](work-as-an-architect.md)

3. **Trace one representative workflow.** Follow a real action from its entry point to its observable outcome. Record the symbols called, decisions made, values passed, and documents read or written. Where authority changes hands, identify the requesting client, the acting client, and the document that receives the write.

4. **Check other callers before generalizing.** Look for callers of the same helper, hook, stored field, or public action. Record where paths converge and where they intentionally differ. For example, tracing a sheet action establishes the sheet path. Follow the macro separately before claiming both use the same owner.

5. **Write at the appropriate level.** Put subsystem responsibilities and handoffs in Level 2. Put the sequence for an individual action in Level 3. At Level 4, follow one component from the entry symbol through the data, branches and writes that deliver its contract. Link the parent workflow, source revision and a test for the observable result, or record the pending check. Keep shared ownership, authority, and compatibility explanations in their root subject notes and link to them from workflows. Register the pages in the overview and update the workflow inventory as coverage grows.

6. **Attach evidence to each claim.** Link to the source path and symbol at the baseline. Identify what an automated check covers. For an observation in Foundry, give the tested revision, role, and outcome. Keep untraced callers and unobserved behavior visible as coverage gaps.

## Check it worked

Render the diagrams. Give a fresh reader the overview and a concrete question, such as “After reload, which component reads the saved result and decides whether the current user can see it?” Check whether they can find the workflow, identify the owner and stored value, reach the evidence, and navigate back. Record any broken route or unsupported claim. [Diagram levels](../../architecture/_overview.md#diagrams)

## If it goes wrong

If source code and an older note disagree, check both revisions before calling the note incorrect. If the code exposes an architectural flaw, document the implemented behavior accurately and record the concern separately. A target design belongs in [Design a new architecture](design-a-new-architecture.md).
