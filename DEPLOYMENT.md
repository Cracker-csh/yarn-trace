# YarnTrace — VPS & Production Deployment Guide (No Docker)

> **Environment Notice:** VPS SSH access was not available during local development. Production VPS deployment and live server testing were **not** executed remotely; all builds and automated verification suites were run locally against the synced database schema.

---

## 1. Prerequisites (Target Linux / Ubuntu VPS or Managed Host)

- **Node.js:** `v22.x` LTS (or `>= 20.18.0`) + `npm`
- **Process Manager:** `pm2` (`npm install -g pm2`)
- **Reverse Proxy:** `nginx` (or Cloudflare Tunnel / Vercel frontend + VPS backend)
- **PostgreSQL:** PostgreSQL 15+ (Managed PostgreSQL / Supabase / native systemd `postgresql` service — **no Docker**)
- **PostgreSQL Client Tools:** `pg_dump` / `pg_restore` for automated backups

---

## 2. Environment Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure production secrets:

```dotenv
NODE_ENV=production
PORT=4000

# Pooled / Runtime PostgreSQL URL
DATABASE_URL="postgresql://USER:PASSWORD@HOST:6543/postgres?pgbouncer=true"

# Direct Session PostgreSQL URL (required by prisma/schema.prisma directUrl for schema push/migrations)
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"

# Generate strong 64+ char secrets before starting production
JWT_ACCESS_SECRET="replace-with-strong-random-access-secret"
JWT_REFRESH_SECRET="replace-with-strong-random-refresh-secret"
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Comma-separated frontend origins (Vercel / custom domain / local)
CORS_ORIGIN=https://your-production-domain.com,https://your-app.vercel.app
ALLOW_TUNNEL_ORIGINS=false
```

### Frontend (`frontend/.env.local` or Host Env Vars)

```dotenv
NEXT_PUBLIC_API_URL=https://api.your-production-domain.com/api/v1
```

---

## 3. Database Schema & Permissions Sync

From `backend/`:

```bash
# 1. Validate schema
npx prisma validate

# 2. Push schema or deploy migrations (uses DIRECT_URL)
npx prisma db push
# Or if using tracked migration files:
# npx prisma migrate deploy

# 3. Generate Prisma Client
npx prisma generate

# 4. Sync RBAC permissions (idempotent: inserts new permission codes & assigns to ADMIN)
node prisma/sync_permissions.js

# 5. Initial baseline seed (first-time empty DB only)
# npm run prisma:seed
```

---

## 4. Production Build & Service Startup (No Docker)

### Unified PM2 Startup (`ecosystem.config.js` at repo root)

```bash
# Build backend & frontend first
cd backend && npm ci && npx nest build && cd ..
cd frontend && npm ci && npm run build && cd ..

# Start/reload both services via PM2
mkdir -p logs
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

*(Note: Stop any running `node dist/main` process on Windows before running `prisma generate` so the Prisma native query engine `.dll.node` is not locked.)*

---

## 5. HTTPS & Nginx Reverse Proxy Requirements

Terminate TLS in `nginx` with Let's Encrypt (`certbot --nginx`) so frontend (`https://app.yourdomain.com`) and API (`https://api.yourdomain.com`) only serve encrypted HTTPS traffic in production:

- **Backend API (`api.yourdomain.com` -> `127.0.0.1:4000`):**
  - Forward `X-Forwarded-For`, `X-Forwarded-Proto $scheme`, and `Host`.
  - Match `CORS_ORIGIN` in `backend/.env` exactly to the HTTPS frontend origin(s), and set `ALLOW_TUNNEL_ORIGINS=false` in production.
- **Frontend (`app.yourdomain.com` -> `127.0.0.1:3000`):**
  - Set `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1` at Next.js **build time**.
  - Set HSTS (`Strict-Transport-Security "max-age=31536000; includeSubDomains"`), HTTP→HTTPS 301 redirect, and client max body size (`10m`).

```nginx
server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/api.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 6. Health Check Verification

The backend exposes a public NestJS health endpoint at `/api/v1/health`:

```bash
curl -fsS http://127.0.0.1:4000/api/v1/health
```

Expected response:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "yarntrace-api"
  }
}
```

Use this endpoint in `nginx`, Uptime Kuma, or PM2/systemd health monitors.

---

## 7. PostgreSQL Backup & Restore Procedure

Schedule a daily cron job using `pg_dump` against `DIRECT_URL` (non-pooled port `5432`):

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/yarntrace"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

# Dump custom-format compressed archive (supports parallel restore & selective table restore)
pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges \
  --file="${BACKUP_DIR}/yarntrace_${TIMESTAMP}.dump"

# Retain last 14 days
find "$BACKUP_DIR" -name "yarntrace_*.dump" -mtime +14 -delete
```

**Restore Drill Command:**

```bash
pg_restore --dbname="$DIRECT_URL" --clean --if-exists --no-owner "${BACKUP_DIR}/yarntrace_YYYYMMDD_HHMMSS.dump"
```

---

## 8. Deployment & Rollback Steps

### Standard Release Workflow

1. **Snapshot Database:** Run the `pg_dump` backup script above before pulling code or altering schema.
2. **Pull & Tag Previous Commit:**
   ```bash
   git rev-parse HEAD > /var/backups/yarntrace/last_good_commit.txt
   git pull origin bhumit_dev
   ```
3. **Sync Schema & Permissions:**
   ```bash
   cd backend
   npm ci
   npx prisma db push
   npx prisma generate
   node prisma/sync_permissions.js
   npx nest build
   ```
4. **Build Frontend:**
   ```bash
   cd ../frontend
   npm ci
   npm run build
   ```
5. **Reload Services & Verify Health:**
   ```bash
   cd ..
   pm2 reload ecosystem.config.js
   curl -fsS https://api.yourdomain.com/api/v1/health
   ```

### Emergency Rollback Procedure

1. Revert code to the recorded good commit:
   ```bash
   git checkout "$(cat /var/backups/yarntrace/last_good_commit.txt)"
   ```
2. Rebuild previous artifacts and reload PM2:
   ```bash
   cd backend && npm ci && npx prisma generate && npx nest build
   cd ../frontend && npm ci && npm run build
   cd .. && pm2 reload ecosystem.config.js
   ```
3. If the release altered destructive schema columns, restore the pre-release database archive via `pg_restore` using `DIRECT_URL`.
