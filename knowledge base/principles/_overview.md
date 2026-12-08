---
title: "Project principles"
updated: 2026-12-07
tags: [principles, workflow]
status: draft
---

# Project principles

Use this catalog to locate standing rules. The supplied notes are starting points. During setup, review their scope with the maintainer, retain existing decisions, and mark an adopted note active with its local approval source. Register new rules here using the [principle template](../templates/principle.md).

| Subject | When it applies |
|---|---|
| [Architecture first](architecture-first.md) | Planning runtime changes and resolving ownership questions |
| [Reuse existing owners](reuse-existing-owners.md) | Changing behavior shared by multiple callers |
| [Public package API](public-module-api.md) | Publishing a supported interface for other packages |
| [Saved data compatibility](saved-data-compatibility.md) | Changing the meaning or shape of stored data |
| [Working and player-facing languages](languages.md) | Documenting language choices and verifying user-visible strings |
| [Refactor pilots and caller verification](refactor-pilot-and-caller-verification.md) | Expanding a contract change beyond its first caller |
| [Regression evidence](regression-evidence.md) | Demonstrating a fix through its affected entry point |
| [Isolated work and approved deployment](approved-deployment.md) | Preparing, verifying and delivering changes |
