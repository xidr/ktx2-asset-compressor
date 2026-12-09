---
title: Refactor pilots and caller verification
created: 2026-12-03
updated: 2026-12-07
tags: [principles, architecture, testing]
status: draft
---

# Refactor pilots and caller verification

Before expanding a new refactor contract, identify its prerequisites, a real caller that can exercise it, any baseline the task requires, and the outcomes that would justify expansion or adjustment.

Record the pilot and caller-verification decisions independently.

- **Pilot passed.** Name the caller and observed result, then identify the callers approved for expansion. If the pilot fails, record the failing case and repeat the pilot after adjusting the contract or implementation.
- **All callers verified.** Record the results for every caller in scope, including intentional differences. Keep closure open while any caller lacks evidence. When the pilot covers the entire scope, its evidence can support both decisions.

Reuse pilot evidence for matching workflow contracts. Run a separate pilot for each materially different workflow. For each decision, give the tested revision and link the evidence. Distinguish automated results from observations in Foundry, including which roles performed the live checks.

[Architecture delivery plan](../architecture/architecture-delivery-plan.md)
