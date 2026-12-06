# Fokuslah! Production Runbook

> Topology and configuration contract: [docs/architecture/deployment.md](../docs/architecture/deployment.md) · Decision: [ADR 0017](../docs/adr/0017-deployment-compose-vps.md).
> **Agents never deploy, push images, or touch production** (AGENTS.md §8.2).

## Stack

```text
            ┌──────────────────────────── caddy (80/443, TLS) ─┐
 Internet ──┤ https://fokuslah.lukas.how       /api, /socket.io ─┼── api:4000
            │                                   everything else ─┼── web:3000
            └── https://fokuslah-api.lukas.how (API + realtime) ─┘
   internal: postgres:5432, redis:6379, migrate (one-shot), seed (tools)
```

| Service    | Image                | Notes                                                          |
| ---------- | -------------------- | -------------------------------------------------------------- |
| `caddy`    | `caddy:2`            | Edge: automatic Let's Encrypt TLS, HSTS, gzip/zstd, routing    |
| `web`      | `fokuslah-web`       | Next.js; build-time `NEXT_PUBLIC_*` baked in (frontend.md §13) |
| `api`      | `fokuslah-api`       | NestJS + Socket.IO + workers; volume `fokuslah_data`           |
| `migrate`  | same image as `api`  | one-shot Drizzle migrations; `api` waits for it                |
| `seed`     | same image as `api`  | tools profile only (`docker compose run --rm seed`)            |
| `postgres` | `postgres:16-alpine` | volume `postgres_data`; not published                          |
| `redis`    | `redis:7-alpine`     | AOF; volume `redis_data`; not published                        |

## Prerequisites

- DNS A/AAAA records for `fokuslah.lukas.how` and `fokuslah-api.lukas.how` → this server.
- Ports 80 and 443 (TCP) and 443 (UDP, HTTP/3) open to the internet.
- Docker and the compose plugin.
- The images built on the server (or retagged from GHCR releases — see `Update`).
- The self-hosted FaceLandmarker model staged on the build host (never committed
  or downloaded): `pnpm --filter @fokuslah/web stage:face /path/to/face_landmarker.task`.
  Run it in a checkout with dependencies installed, or copy the resulting
  `apps/web/public/models/face-v1/` directory to the build host. The web image
  build fails without it, and camera calibration cannot load the model without it.

## First deploy

1. Stage the FaceLandmarker model (once per checkout, and again when the model
   version changes), then build the images from the repository root (repo-root
   build context):

   ```bash
   pnpm --filter @fokuslah/web stage:face /path/to/face_landmarker.task
   docker build -t fokuslah-api:latest -f apps/api/Dockerfile .
   docker build -t fokuslah-web:latest -f apps/web/Dockerfile \
     --build-arg PLAYWRIGHT_API_REWRITE=0 \
     --build-arg NEXT_PUBLIC_APP_URL=https://fokuslah.lukas.how \
     --build-arg NEXT_PUBLIC_REALTIME_URL=https://fokuslah-api.lukas.how \
     --build-arg NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT=false \
     --build-arg NEXT_PUBLIC_FEATURE_ENFORCEMENT=false \
     --build-arg NEXT_PUBLIC_FEATURE_AI_PLANNING=false \
     --build-arg NEXT_PUBLIC_FEATURE_SOCIAL=false \
     .
   ```

   `PLAYWRIGHT_API_REWRITE=0` disables Next's same-origin `/api` rewrite so the Caddy edge does the routing (the documented production pattern).

2. Configure the environment:

   ```bash
   cp .env.production.example .env
   # fill POSTGRES_PASSWORD, JWT_ACCESS_SECRET, SMTP_URL, MAIL_FROM,
   # VAPID_*, FILE_ENCRYPTION_KEYS (see the comments in the template)
   ```

3. Start the stack:

   ```bash
   docker compose up -d
   ```

   The `migrate` one-shot runs first; `api` then `web` then `caddy` start in order.

4. Optional first-run admin bootstrap:

   ```bash
   docker compose run --rm seed
   ```

5. Smoke checks:

   ```bash
   curl -fsS https://fokuslah.lukas.how/api/v1/health/ready
   curl -fsS https://fokuslah-api.lukas.how/api/v1/health/ready
   ```

   Then open <https://fokuslah.lukas.how/en> and sign in (or use the seeded admin).

## TLS notes

- Caddy obtains Let's Encrypt certificates on first start (ACME HTTP-01/TLS-ALPN). Rate limits apply; if the domains change, update the Caddyfile and `docker compose restart caddy`.
- Production cookies are `Secure` (auth.md); this stack is HTTPS-only, so nothing else is needed. Never lower `COOKIE_SECURE`.
- The Let's Encrypt account and certificates persist in the `caddy_data` volume; do not delete it casually.

## Update

```bash
git pull && git checkout <release-tag>
# rebuild with the same build args as above, then:
docker compose up -d
```

The gitignored FaceLandmarker model is not fetched by `git pull`; keep the
staged `apps/web/public/models/face-v1/` directory on the build host, or run
`pnpm --filter @fokuslah/web stage:face /path/to/face_landmarker.task` again
after a clean checkout or a model-version bump.

Migrations run automatically via the `migrate` service. Destructive migrations require a manual maintenance window (deployment.md §6).

## Rollback

```bash
docker tag fokuslah-api:<previous-tag> fokuslah-api:latest
docker tag fokuslah-web:<previous-tag> fokuslah-web:latest
docker compose up -d
```

Migrations must be backward compatible for one release (expand/contract).

## Backup / restore

Nightly cron on this server (deployment.md §6):

```bash
docker compose exec -T postgres pg_dump -U fokuslah_user -Fc fokuslah_db > backup-$(date +%F).dump
docker run --rm -v fokuslah_postgres_data:/data -v $PWD:/backup alpine \
  tar czf /backup/fokuslah-data-$(date +%F).tar.gz -C /data .
```

Copy both off-site (encrypted). Keep 14 daily, 8 weekly. Restore: stop the stack, restore the volume, `docker compose up -d`.

## Alternative: cloudflared edge

Instead of Caddy you can terminate TLS at Cloudflare and run a host-level `cloudflared` daemon forwarding to the compose services:

- Remove the `caddy` service (or `docker compose up -d api web postgres redis migrate`).
- Publish ports for `web` (`3000`) and `api` (`4000`) to the loopback interface (add `ports: ["127.0.0.1:3000:3000"]` / `["127.0.0.1:4000:4000"]`).
- Point the two Cloudflare tunnels (or hostnames of one tunnel) at `http://localhost:3000` and `http://localhost:4000`.
- Keep `TRUST_PROXY` at its default (`172.16.0.0/12`): cloudflared connects from the host through the Docker bridge (the NATed source is the bridge gateway), so it is already a trusted hop and the API still resolves the real client from `X-Forwarded-For`. Never set `TRUST_PROXY=1` here — that trusts every hop and lets clients spoof their IP via a forged `X-Forwarded-For`.
- Keep the same build args; the web app does not need the rewrite for this shape either, but if you keep `PLAYWRIGHT_API_REWRITE=1` the REST calls stay same-origin through Next instead.

With cloudflared, Caddy's Let's Encrypt flow is unused and the `caddy_data` volume is not needed.
