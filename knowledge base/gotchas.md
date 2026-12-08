---
title: Shared Foundry gotchas
created: 2026-12-07
updated: 2026-12-07
tags: [foundry, gotchas]
status: active
---

# Shared Foundry gotchas

- **ApplicationV2 windows can outgrow the viewport.** In Foundry 14.369 an auto-height window can be positioned before asynchronous content finishes loading. Open it at the smallest supported viewport, wait for the content, and check that the bottom controls are still reachable.
- **Chat cards can reveal a private roll.** A custom renderer that rebuilds a card from flags can expose content Foundry hid. Check message visibility before rendering and carry the original audience through any follow-up messages. View both cards as the sender, a recipient and an excluded player.
- **Compendium source edits can miss the shipped pack.** Rebuild the pack and check the changed entry in the artifact intended for release. Opening a LevelDB pack with `classic-level` can rewrite its files even during inspection. Read a disposable copy of the closed pack and deploy the untouched build. [Deployment procedure](how-to/deploy-to-live.md)
- **Hooks can perform the same write on several clients.** For a hook delivered to multiple clients, identify which client owns the write. Trigger the action once with two clients connected and check for one stored result. If a GM can resume the action after a handover, have the next GM retry and check that the result still occurs only once.
- **Object updates can retain deleted keys.** On v14, updating a stored object or flag with `{}`, or omitting a key from the update, can merge with the existing value. Use the field deletion or replacement operation supported by the target version. Re-read the document and check that the old key is absent.
- **Unlinked tokens have their own actors.** Looking up a world actor by ID gives the base actor. Resolve the acting token's actor, including when a delayed action resumes. Place two unlinked tokens from one base actor, act on one, and confirm that the other token and the base actor keep their original values.
