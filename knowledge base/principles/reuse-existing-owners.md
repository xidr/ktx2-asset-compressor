---
title: Reuse existing owners
created: 2026-12-03
updated: 2026-12-07
tags: [principles, architecture]
status: draft
---

# Reuse existing owners

Use the existing owner when its contract fits. Trace the normal entry points and share the rule or prepared fact when callers must agree. Keep caller-specific policy with the workflow that owns it. [Component boundaries](../architecture/component-boundaries.md)

Compare write families before extracting shared operations. Compare the requester, authority, original subjects, audience, retry key, persisted receipts and recovery. Share write machinery once a second family shows the same semantics. [State and authority](../architecture/state-and-authority.md)

## Check

Name the existing owner and relevant callers. If a change extracts shared behavior, show which callers require the same result and how their distinct behavior is preserved.
