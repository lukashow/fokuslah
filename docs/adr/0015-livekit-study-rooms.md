# ADR 0015: Self-Hosted LiveKit for Study Room Video

## Context

Phase 4 virtual study rooms require video calling among participants (up to 16).

## Decision

Use self-hosted LiveKit (open-source SFU) as a Docker service. The API issues short-lived LiveKit access tokens (`livekit-server-sdk`); web uses `livekit-client`, Android the LiveKit Android SDK. Rooms are never recorded.

## Consequences

- One more service with UDP ports to operate.
- Scales beyond peer-to-peer limits; media never passes through the API.

## Alternatives Considered

- **Peer-to-peer WebRTC mesh with Socket.IO signaling:** No media server, but a practical limit of about 6 participants and higher client bandwidth.
