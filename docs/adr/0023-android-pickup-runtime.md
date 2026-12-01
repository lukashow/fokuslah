# ADR 0023: Android pickup sensing and delivery to the desktop host

**Status: PROPOSED — separate approval and privacy clearance required.** [CR-0010](../change-requests/CR-0010-android-companion.md) specifies a P2 distraction source; it does not authorize new collection under PRV-05 or a background-service type. This does not supersede [ADR 0010](./0010-on-device-attention-monitoring.md) or [ADR 0013](./0013-android-stack.md).

## Context

A bound Android companion can distinguish some phone pickups without a camera; the desktop host still owns the violation and automatic timer commands. Movement, screen-on broadcasts and missed signals are not individually proof of a pickup. The app must respect [Android's sensor delivery limits](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview) and [foreground-service start restrictions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start). No always-on or silently rearmed monitor is approved.

## Decision (proposed)

Compare session-limited, user-started visible sensing with operation only while reliable sensor input is available; both must become unavailable rather than fabricate evidence. Evaluate motion/proximity and display/keyguard state locally; use only the existing disclosed package-level app-access service for the exemption check, not Usage Access or accessibility node text. Consider a first-party, authenticated, sequenced, live eligibility transition to the current desktop host (onset/clear and freshness only). Never relay raw measurements, package identity or unlock history. Do not queue/replay observations or turn FCM into a sensor transport.

## Consequences

First obtain a documented PRV-05 review of local inputs, transient processing, the proposed transition and the ordinary retained violation record; otherwise defer pickup. With synthetic fixtures, test wrong device/owner, revoked binding, duplicate, reordered and obsolete input, both camera-overlap orderings and host loss. Before enabling penalties, record physical stock/OEM evidence for screen off, Doze, process loss, false positives and cost; agree thresholds, freshness/loss cutoff, persistent episode promotion semantics and any lawful OS service type/user disclosure. No platform workaround, forced battery exemption, library approval or change to camera HAND follows from this draft.

## Alternatives considered

- **Phone posts confirmed violations or timer commands:** rejected; splits the host's grace timer and deduplication authority and could charge one phone episode twice.
- **Background polling, delayed jobs or retained sensor/usage history:** rejected; stale samples cannot establish continuous eligibility. If support or privacy evidence is insufficient, leave the optional source unavailable and preserve existing camera and pairing behavior.
