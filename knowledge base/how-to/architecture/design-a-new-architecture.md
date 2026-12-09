---
title: Design a new architecture
created: 2026-12-07
updated: 2026-12-08
tags: [procedure, architecture, design]
status: draft
---

# Design a new architecture

## When to use

Use this procedure when the user needs a target design for a Foundry system, module, subsystem, or workflow. For a new capability inside an existing package, reuse the current package map and design only the boundaries and interactions the capability changes. [Architecture levels and folder map](work-as-an-architect.md)

## Steps

1. **Define the outcome.** Name the users or external callers, what initiates the behavior, and the observable result. Record constraints that shape the design, including existing data, supported integrations, and permissions where relevant.

2. **Establish the starting point.** Trace any existing behavior the design will reuse or replace. Identify its owner, callers, stored data, and tests. For a capability with no predecessor, identify the existing boundaries it must join.

3. **Place the responsibility.** At Level 1, show where the capability fits and which subsystems exchange information. At Level 2, name the owner of each shared responsibility. Label each handoff with the request, data, result, or authority being transferred.

4. **Walk a real workflow.** At Level 3, follow a representative action from its normal entry point to its result. Include branches that change the outcome or the client allowed to act. Trace a second caller when it relies on the same behavior through a different entry point. For example, a sheet button and a macro may both update the same document.

5. **Settle the design choices.** Explain the consequences of meaningful alternatives. Identify the choice the user needs to settle and record the approved design in the owning architecture note. Use a dated decision record when the reasoning should survive a future change.

6. **Map the design to delivery.** For each workflow, identify what can be reused, adapted, or replaced, and what is missing. Order the build steps by dependency. Name the compatibility obligations and a real caller that can exercise the first implementation. [Architecture delivery plan](../../architecture/architecture-delivery-plan.md)

7. **Sketch the component implementation when the workflow is ready to build.** Mark the diagram as proposed and link the approved contract or decision. Show how the owner would turn inputs into results, including the guard or write each caller relies on. Leave private choices open to the builder. Define an observable check for every affected entry point. Once built, trace the actual symbols and record the revision and evidence. For a refactor, record separately what a successful pilot proves and what evidence will close the remaining callers. [Pilot and caller verification](../../principles/refactor-pilot-and-caller-verification.md)

## Check it worked

Walk a concrete example through the diagrams. A builder should be able to name the entry point, owner, result, and verification case. If the workflow saves data for later use, the design should answer which value the later caller reads even when the original inputs have changed.

## If it goes wrong

If two components appear to own the same decision, trace a case where they could disagree and settle which one has authority. If a proposed boundary depends on an assumption about existing behavior, verify the caller or record the assumption as open before building against it.
