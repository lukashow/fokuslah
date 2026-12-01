# CR-0008: Disposable Dockerized Redis for automated suites

| Field                         | Value                                                      |
| ----------------------------- | ---------------------------------------------------------- |
| Status                        | APPLIED                                                    |
| Requested by                  | User (chat)                                                |
| Date                          | 2026-12-01                                                 |
| Phase                         | P1                                                         |
| Type                          | TECH_DECISION                                              |
| Breaking for implemented code | no (dev/CI only; new `REDIS_TEST_PORT` and a new test URL) |

## 1. Request (verbatim)

> For the Redis, set it up in Docker (CR may be required). Update the documentation when done.

## 2. Interpretation

- Automated suites previously shared the development Redis (`redis://127.0.0.1:6379/15`). The API e2e global setup flushed DB 15, but the web Playwright suite did not: register rate limits and socket state leaked between runs, so local reruns needed a manual flush.
- Give every suite a **disposable Docker instance**: `redis-test` (no volume, AOF off, loopback only, host port from `REDIS_TEST_PORT`, default 6380). Development keeps the persistent `redis` service on 6379.
- Both harnesses flush only the test database before running: the API e2e global setup already did; the web Playwright config gains a global setup that validates `REDIS_URL_TEST` and flushes DB 15 before the API server starts.
- CI maps its Redis service to the same host port (6380) so `REDIS_URL_TEST` is identical locally and in CI.
- No production or application-runtime change: `REDIS_URL` remains the runtime connection; only test targets move.

## 3. Decisions

| #   | Question                                       | Decision                                                                    | Decided by      |
| --- | ---------------------------------------------- | --------------------------------------------------------------------------- | --------------- |
| 1   | Separate container or shared dev Redis?        | Separate `redis-test` service (no persistence) for all automation           | user (verbatim) |
| 2   | Which port/database?                           | Host `REDIS_TEST_PORT` (6380) → container 6379; suites still select DB 15   | agent           |
| 3   | How are leftover keys cleared?                 | Harness global setup flushes DB 15 (API e2e existing; web Playwright added) | agent           |
| 4   | Does CI keep a single Redis service container? | Yes, mapped to 6380 and `REDIS_URL_TEST` updated                            | agent           |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                       | Edit                                                                                           |
| --- | ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1   | `docs/architecture/deployment.md` §2 | Add the `redis-test` local service row and its purpose                                         |
| 2   | `docs/architecture/deployment.md` §4 | Add `REDIS_URL_TEST` and `REDIS_TEST_PORT`; state that automation uses the disposable instance |
| 3   | `docs/standards/testing.md` §2–§3    | Note `redis-test` in prerequisites and the flush in both global setups                         |
| 4   | `README.md`                          | Local ports and the test-DB/test-Redis paragraph                                               |

### 4.2 Code & roadmap impact

| Area                     | Impact                                                                          |
| ------------------------ | ------------------------------------------------------------------------------- |
| Implemented WPs affected | M0-08 (infra), M1-02/M1-03 test harness; no product behaviour                   |
| New / changed WPs        | none                                                                            |
| Database / API breaking? | no                                                                              |
| New dependencies / ADR   | `ioredis` as a web dev dependency (already an approved Redis client in the API) |

### 4.3 Risks & open points

- Existing local `.env` files must point `REDIS_URL_TEST` at port 6380 and run `docker compose up -d redis-test`; otherwise suites fail with a clear message from the global setup.
- Developers who only run unit tests do not need the extra container.

## 5. Application Log

| Commit | Summary                                                    |
| ------ | ---------------------------------------------------------- |
| —      | See the branch commits recorded in `docs/PROJECT_STATE.md` |

`pnpm docs:check`: pass
