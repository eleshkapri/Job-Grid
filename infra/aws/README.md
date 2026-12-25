# AWS Amplify Deployment Guide — Job Grid

Root build specification lives in [amplify.yml](../../amplify.yml) configured for the `Frontend/` monorepo root (`appRoot: Frontend`, output `dist`).

## Frontend Environment Variables (Amplify Console)
- `VITE_API_URL` — Public HTTPS URL of your deployed Backend API (leave empty only when served behind a same-origin proxy).

## Backend Hosting (Container / ECS / App Runner / EKS)
Deploy `Backend/Dockerfile` separately (Amplify hosts the static React frontend; stateful API/WebSocket/database services require a container runtime or Amplify Gen 2 backend):
- `NODE_ENV=production`
- `JWT_SECRET` (minimum 32 random bytes)
- `CORS_ORIGINS=https://<your-amplify-domain>`
- `COOKIE_SAME_SITE=none` (cross-origin HTTPS) or `lax` (same-origin custom domain)
- Optional managed services:
  - `REDIS_URL=rediss://...` (switches cache adapter from in-memory to RESP2 Redis over TLS)
  - `DATABASE_URL=postgres://...` (apply `Backend/src/config/postgres.schema.sql` for PostgreSQL + `pgvector`)

## Rollback
Amplify Hosting preserves prior build deployments so reverting a broken release is a single rollback action inside the Amplify console.
