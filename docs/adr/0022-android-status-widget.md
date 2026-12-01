# ADR 0022: Rendering the optional Android status widget

**Status: PROPOSED — separate approval required.** [CR-0010](../change-requests/CR-0010-android-companion.md) approves an optional P2 surface, not a library or version. [ADR 0013](./0013-android-stack.md) remains in force.

## Context

The home-screen widget displays the same goal progress, remaining session time and lock status as the paired companion. It is not a timer host, enforcement service or monitoring permission. Its absence or removal must not change session or lock behavior. The Quick Settings tile is a separate, user-added status refresh action.

## Decision (proposed)

Evaluate the platform `AppWidgetProvider`/`RemoteViews` implementation first. Render from a minimal observer snapshot and a deadline; do not start a service or poll the network every second. Test the goal ring with an accessible text equivalent, the running and paused timer, no goal, offline/expired status, sign-out and account switching. Stale data must not look live and must not reveal the previous account.

## Consequences

The platform approach introduces no new runtime package but requires a separate widget layout. Compare [Jetpack Glance](https://developer.android.com/develop/ui/compose/glance) only if the native design misses a requirement: Glance provides Compose-style widget APIs, not arbitrary Compose UI. Record device/launcher compatibility from API 26, accessibility, cold-start cost, package size, transitive dependencies and stale-state handling. Use [Android's widget update guidance](https://developer.android.com/develop/ui/views/appwidgets/advanced). A separate acceptance decision must name the renderer and, for Glance, the dependency/version before the approved stack changes.

## Alternatives considered

- **Glance first:** may simplify layout authoring, but adds a dependency before there is evidence that the native renderer falls short.
- **Dedicated timer service or frequent worker:** rejected. Removing a widget must not disrupt any core behavior. The platform `TileService` refreshes status on deliberate user action; it neither starts sessions nor bypasses locks.
