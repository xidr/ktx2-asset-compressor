---
title: "Implementation baseline and verification"
created: 2026-12-07
updated: 2026-12-09
status: active
tags: [architecture, verification, file-picker]
---

# Implementation baseline and verification

On 2026-12-08, separate GM and player sessions exercised Foundry 14.371 in the `gurps-4e-x-test` world using the `gurps-4e-x` system. The installed compressor was inactive at `ca76430`. The GM browser generated the UASTC fixture with the Khronos WebAssembly library shipped with Foundry. [Dated trial and setup](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08)

| Scope | Observation and evidence |
|---|---|
| GM upload | User Data listed the 564-byte WebP and 8,400-byte KTX2. A later hash check confirmed the original WebP bytes. [Upload observation](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) |
| GM save and player render | The GM manually selected the KTX2 and submitted the tile. After reload and reopening the scene, both clients saw the saved path, 128 × 64 dimensions, the expected quadrant orientation and transparency. [GM and player observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) |
| Existing or contested filename | A sequential duplicate was rejected and the existing hash survived. In one concurrent trial, one request was rejected and the downloaded bytes matched the successful request. Exclusive creation remains unverified. [Collision observations](diagrams/03-workflows/convert-one-webp.md#native-foundry-checks-on-2026-12-08) · [Storage source trace](diagrams/04-component-implementation/conversion-contracts.md#storage-evidence-and-shipping-condition) |
| Module integration and live pilot, 2026-12-09 | Two signed-in GMs uploaded distinct UUID siblings in isolated 14.371 local User Data. At `59dd000` the live GM saved one tile edit and dismissed another. Both roles rendered the saved KTX2 after reload. [Native integration](architecture-delivery-plan.md#native-upload-integration) · [Module pilot](diagrams/03-workflows/convert-one-webp.md#live-module-pilot-on-2026-12-09) |
| Post-upload behavior at `b05e061` | Offline checks exposed direct picker replacement, stalled picker follow-up and out-of-order listing replies. All three are closed at `25e59b1` in offline caller checks. [Findings](2026-12-09-conversion-conformance-audit.md#implementation-findings) · [Fixes and verification](2026-12-09-conversion-conformance-audit.md#fixes-and-caller-verification) |
