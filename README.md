# App Generator (Config-Driven Mini App Platform)

This repo contains a **config-driven app runtime** that generates UI + APIs + DB schema from JSON configuration.

## Repo Structure
- `config/app.json` – master configuration
- `apps/backend` – Node.js (TypeScript) dynamic API + DB runtime
- `apps/frontend` – React (Vite) dynamic UI runtime

## Quick Start

### 1) Backend
```bash
cd apps/backend
cp .env.example .env
npm install
npm run dev
```

### 2) Frontend
```bash
cd apps/frontend
npm install
npm run dev
```

### 3) Config
Update `config/app.json` (and optionally `apps/frontend/public/config/app.json`).

## Notes
- Supports **dynamic entities**, **CRUD**, **auth**, and **user-scoped data**.
- On startup, the backend **creates/extends tables** to match config fields.
- Unknown/missing fields are handled gracefully.

## Environment
Backend uses `DATABASE_URL` (PostgreSQL). Example:
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app_generator
JWT_SECRET=dev_secret
PORT=4000
```
