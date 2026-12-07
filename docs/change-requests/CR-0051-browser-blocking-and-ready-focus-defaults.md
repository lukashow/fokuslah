# CR-0051: Automatic browser blocking and ready Focus setup defaults

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project requester |
| Date | 2026-12-08 |
| Phase | P1 (M2, M3, M4, M7, M8) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No API removal proposed; overrides saved browser off preferences while enforcement is enabled |

## 1. Request (verbatim)

> 4.pic4:remove the blocking rules (focus mode and daily accountability), remove the whole one, it default by on permanent now unless the blocking extension is not using
>
> 5.pic5: make all the available function (like face tracking in pic5) is selected by default when user switch inside the focus tab

## 2. Proposed behavior

- Remove the browser **Focus Mode** and **Daily Accountability** switches. When browser enforcement is enabled and a signed-in extension has the needed permission, apply both policies automatically. A saved browser off preference no longer disables its policy. Do not claim blocking from install/registration alone. Preserve the existing focus/daily timing, daily goal requirement, rule lists, mismatched-device behavior, temporary/emergency unlocks and Android settings.
- On entering a new Focus setup, preselect only capabilities that are already ready, authorized and opted into where required. In the screenshot, previously authorized, calibrated face tracking can be selected; screen not shared, extension not ready and disconnected Android methods remain unselected.
- Preselection is just a draft choice: opening the tab must not request capture permissions, calibrate, start screen sharing, send frames, start a focus session or change account settings. Required per-session screen consent and capture remain explicit and have no default approval. Start does not grant permissions by itself. The user can deselect each optional monitoring method before starting; late readiness responses must not undo a manual choice.
- This proposal does not change Android's independent blocking preferences or force activation through the Focus setup form.

## 3. Decisions to approve

| Topic | Recommended interpretation |
| --- | --- |
| Which settings disappear? | Remove both browser switches shown in the screenshot, not the browser strategy or Android options. Do not remove existing contract fields; treat the old browser booleans as compatibility fields until an explicitly approved retirement. |
| Existing browser opt-outs | Existing off values would no longer prevent these two browser policies once the feature is enabled. Keep feature flags, extension permissions and existing emergency/temporary unlocks intact. |
| What counts as ready? | Confirm actual permission/consents, calibration validity and device/session readiness, not feature visibility or registration alone. Never open a picker or grant new permissions from a default. Browser blocking follows the always-on policy, not a redundant per-session override. |

## 4. Impact Analysis

| Area | Planned propagation after approval |
| --- | --- |
| Product and business | [Scope](../product/scope.md); [feature rules](../business/feature-rules.md) focus setup and BR-ENF-01/02/03; [permissions](../business/permissions.md) existing owners and consent. Supersede the saved browser off behavior in CR-0048. |
| Feature specs | [Enforcement](../features/enforcement.md), [focus sessions](../features/focus-sessions.md), [attention monitoring](../features/attention-monitoring.md), [screen monitoring](../features/screen-monitoring.md), and [device pairing](../features/device-pairing.md) for UI, readiness and acceptance. |
| Architecture and privacy | [Extension](../architecture/extension.md), [frontend](../architecture/frontend.md), and [security](../standards/security.md): preserve first-party requests, camera-local processing, explicit capture and per-session screen consent. |
| Tracking and testing | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md) and [Changelog](../CHANGELOG.md). Verify existing opt-outs, flag-off, missing extension, permission denied, active focus, no daily goal/goal met, unlocks, Android isolation and no capture on mounting Focus. |

### Code and rollout

The server must enforce browser defaults consistently; deleting the checkboxes alone is insufficient. Review old Web and Extension clients and state payloads for compatibility. No destructive database change or production flag change is part of this proposal. If an implementation needs a breaking contract or different consent policy, seek separate approval.

## 5. Application Log

Approved and applied locally on 2026-12-08. Verified browser/Android HTTP policy, no-capture Focus defaults, and manual deselection with local tests. No production or flag change.
