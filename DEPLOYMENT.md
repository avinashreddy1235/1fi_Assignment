# Deployment Improvements

## Overview

This document describes the deployment improvements made to make the application more production-ready (Task 4, Option B).

---

## Changes Made

### 1. Backend Dockerfile — Multi-Stage Build

**Before:** Single-stage `node:18` image with `COPY . .` and `npm install` (includes dev dependencies).

**After:**
- **Multi-stage build** — separates dependency installation from the final image
- **`node:18-alpine`** — smaller base image (~120MB vs ~900MB)
- **`npm ci --omit=dev`** — installs only production dependencies with deterministic versions
- **Non-root user** — runs as `appuser` instead of root, reducing attack surface
- **`NODE_ENV=production`** — enables Node.js production optimizations

### 2. Frontend Dockerfile — Build + Nginx

**Before:** Single-stage `node:18` image running `react-scripts start` (development server in production).

**After:**
- **Build stage** — compiles the React app to static files
- **Nginx stage** — serves static files with `nginx:alpine` (~25MB vs ~900MB)
- **SPA routing** — configured `try_files` for client-side routing support
- Eliminates the Node.js runtime entirely in the final image

### 3. `.dockerignore` Files

Added `.dockerignore` for both backend and frontend to exclude `node_modules`, `.git`, and other unnecessary files from the Docker build context. This:
- Reduces build context size and speeds up builds
- Prevents host `node_modules` from overriding container dependencies

### 4. Docker Compose Improvements

| Change | Reason |
|--------|--------|
| Upgraded to `version: '3.8'` | Enables `depends_on` health check conditions |
| `postgres:15-alpine` | Smaller image |
| **Health check on `db`** | `pg_isready` check ensures Postgres is accepting connections |
| **Health check on `backend`** | Uses the `/api/health` endpoint |
| `depends_on: db: condition: service_healthy` | Backend waits for DB to be healthy before starting (previously, backend could start before DB was ready) |
| **Environment variables for DB** | Backend reads `DB_USER`, `DB_PASSWORD`, etc. from env vars instead of hardcoded values in source |
| `restart: unless-stopped` | All services auto-restart on failure |

### 5. Database Config via Environment Variables

`backend/src/config/db.js` now reads connection details from environment variables (`DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_NAME`) with fallback defaults. This allows different credentials per environment without code changes.

---

## How to Run

```bash
docker compose up --build
```

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001/api
- **Database**: PostgreSQL on port 5432

## Production Considerations

For a real production deployment, additional steps would include:
- Store secrets in a `.env` file (not committed to git) or use Docker secrets
- Add SSL/TLS termination (e.g., via a reverse proxy like Traefik or Caddy)
- Set up log aggregation and monitoring
- Add rate limiting and request size limits to the backend
- Configure proper CORS origins instead of allowing all origins
