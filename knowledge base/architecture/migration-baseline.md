---
title: "Implementation baseline and verification"
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, verification, file-picker]
---

# Implementation baseline and verification

On 2026-12-08, separate GM and player sessions exercised Foundry 14.371 in the `gurps-4e-x-test` world using the `gurps-4e-x` system. The installed compressor was inactive at `ca76430`. The GM browser generated the UASTC fixture with the Khronos WebAssembly library shipped with Foundry. [Dated trial and setup](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

| Scope | Observation or pending check |
|---|---|
| GM upload | User Data listed the 564-byte WebP and 8,400-byte KTX2. A later hash check confirmed the original WebP bytes. [Upload observation](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) |
| GM save and player render | The GM manually selected the KTX2 and submitted the tile. After reload and reopening the scene, both clients saw the saved path, 128 × 64 dimensions, the expected quadrant orientation and transparency. [GM and player observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) |
| Existing or contested filename | A sequential duplicate was rejected and the existing hash survived. In one concurrent trial, one request was rejected and the downloaded bytes matched the successful request. Exclusive creation remains unverified. [Collision observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) · [Storage source trace](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) |
| Pending module behavior | The GM-only row, dialog, preferences, bundled encoder, automatic field application and player absence of controls await implementation and testing. The conversion pilot also requires a verified writer. [Module acceptance checks](diagrams/03-workflows/convert-one-webp.md#acceptance-checks) · [Delivery dependencies](architecture-delivery-plan.md#storage-integration-is-blocked) |
