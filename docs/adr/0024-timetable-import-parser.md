# ADR 0024: Server-side iCalendar parser for timetable files

**Status: PROPOSED — dependency decision pending.** [CR-0011](../change-requests/CR-0011-calendar-import-ocr-milestones.md) approves file import in P3, not a parser dependency, subscription service or external data connection.

## Context

A weekly FixedBlock cannot represent arbitrary [iCalendar events and recurrence](https://www.rfc-editor.org/rfc/rfc5545.html). Losing a holiday or moving a lecture by an hour changes a user's available focus time. Both preview and commit need the same bounded interpretation on the server.

## Decision (proposed)

Evaluate a maintained offline parser with recurrence and time-zone support (one candidate: [ICAL.js](https://github.com/kewisch/ical.js)) against a narrowly scoped server adapter. Require exact occurrence instants over the chosen term before mapping to weekly fixed blocks; otherwise materialize supported dates or flag the series. Never fetch URLs, resolve external attachments, act on invitations or deliver alarms.

## Consequences

M9-04 must test synthetic university/Google-style files, DST and floating times, moved instances keyed by their original recurrence identity, exclusions, all-day end dates and the business caps. Record the supported subset, handling of unbounded or unsupported rules, time-zone data provenance, licence, memory/CPU limits, cancellation and worst-case expansion **before approval**. No vendor calendar accounts or new client network origin. No parser has been selected.

## Alternatives considered

- A restricted in-house parser avoids an extra dependency but must pass the same exception and time-zone fixtures. Silently dropping unsupported properties that change the dates is unacceptable.
- A remote calendar service, subscription or provider API would handle data outside the approved one-file flow; it is out of scope.
