---
title: Review architecture documentation
created: 2026-12-07
updated: 2026-12-08
tags: [procedure, architecture, review, documentation]
status: draft
---

# Review architecture documentation

## When to use

Use this procedure to assess whether existing architecture notes are accurate, sufficiently complete for their stated scope, and usable by their intended reader. The deliverable is a set of findings with evidence, or a clean result bounded by what was reviewed.

## Steps

1. **Establish what the document claims.** Identify its audience, scope, architecture level, and status. For a baseline, record the source revision it describes. For a target design, identify the approved decision and which behavior is still planned. Record the documentation revision under review.

2. **Test navigation from the reader’s starting point.** Start at the [architecture overview](../../architecture/_overview.md) with a realistic question. Follow the links to the relevant subsystem, workflow, owner, and evidence. Render the diagrams and inspect their labels and arrows. Note where answering the question required knowledge the documentation never supplied.

3. **Verify the substantive claims.** For shipped behavior, trace the named callers at the stated revision. For each Level 4 diagram, follow the named symbols through each material branch. Check that the actual return, write or cleanup matches the guarantee and that the cited evidence exercises it. Check ownership, call direction, state changes, and authority. For planned behavior, compare the notes with the approved contract and check whether they give callers consistent obligations and a verifiable outcome.

4. **Check the claimed coverage.** Compare the overview, inventory, diagrams, and subject notes. Look for missing entry points, contradictory ownership, intentional differences presented as universal behavior, and planned work presented as shipped. Follow test and live-evidence links far enough to establish what they actually demonstrate.

5. **Classify each finding.** A documentation defect means the reader is misled or cannot find a needed answer. A design concern means the notes accurately describe behavior whose design may need attention. An evidence gap means the available material cannot establish a claim. Report each according to what the evidence supports.

## Finding format

| Field | What to record |
|---|---|
| Location | Note, heading, diagram node, or link |
| Claim or reader question | What the note says or what the reader needs to find |
| Evidence | Source revision, symbol, decision, test, or observed navigation result |
| Consequence | What the reader would misunderstand or be unable to do |
| Correction or next question | The smallest documentation correction, or the design decision or verification still needed |

For example, a module diagram might show that reopening a preview reads a saved value. If the handler reads the current document on each open, identify the incorrect edge and cite the handler. If the diagram matches the handler and users want a historical preview, record that as a design question.

## Check it worked

Each finding can be reproduced from its location and evidence. The report states which notes, revisions, and reader routes were checked and which remain unverified. After a correction, repeat the affected trace or navigation route.
