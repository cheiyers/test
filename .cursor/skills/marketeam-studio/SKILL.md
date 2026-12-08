---
name: marketeam-studio
description: >-
  Build, extend, debug, and publish the Marketeam AI Video Desk (落地页 + 工作台).
  Use when working on Marketeam, AI video studio, desk modules, overlay API setup,
  GraphModuleRail, auth/register/login, providers (banana/jimeng/custom/pollinations/local_motion),
  or apps.grok.bot publish for this product.
---

# Marketeam AI Video Desk

Product: marketing landing + authenticated AI video desk. Live app slug `marketeam-studio` → `https://marketeam-studio.apps.grok.bot`.

## When to use

- Changing landing, desk UI, module pipeline, auth, providers, or publish flow
- Debugging login/register, 404 on `/api/*`, CORS, Cursor identity gate
- Adding modules or binding per-module API keys

## Stack

| Layer | Path / tech |
|-------|-------------|
| Frontend | Vite + React + TS (`src/`) |
| Landing | `src/landing/` — orbit rings + CTA into desk |
| Desk | `src/desk/` — full-bleed workbench |
| API | Express (`server/index.js`) |
| Auth / store | `server/auth.js`, `server/store.js` |
| Security | `server/security.js` — SSRF allowlist, rate limits, ffmpeg queue |
| Providers | `server/providers/*.js` |
| Cursor identity | `cursor/identity.ts` (+ `identity.dev.ts` for local) |
| Data | `/tmp/marketeam-desk-data` (ephemeral; wiped on republish) |

Start command (production / published app):

```bash
NODE_ENV=production node --import tsx server/index.js
```

Dev: `npm run dev` (Vite) + API as configured in package scripts.

## Product UX invariants

1. **Landing**: brand-first orbit composition; do not turn the first viewport into a dashboard.
2. **Desk module rail**: `GraphModuleRail` — scrollable particle / node graph for ANALYZE → PLAN → ASSETS → PROMPT → GENERATE. Do not replace with a dense card grid unless asked.
3. **Results**: module outputs open as **run-time stage modals** (portals), not inline panels cluttering the desk.
4. **API setup**: overlay / `SetupModal` — bind providers per module; keys stay server-side encrypted in store.
5. **Language**: UI mixes zh labels + en module ids (`ANALYZE`, `PROMPT`, …).

## Auth model (do not regress)

- **Login / register UI removed.** Desk entry mints an anonymous guest via rate-limited `POST /api/auth/guest` only.
- Sessions: `desk_session` cookie **and** `x-desk-session` / localStorage; session tokens stored hashed; provider secrets sealed at rest.
- `requireAuth` must **not** mint guests (401 if no session). Cap guest/account counts; prune idle guests.
- `/api/auth/login` and `/api/auth/register` return **410 AUTH_DISABLED** — do not rebuild AuthScreen unless product asks.
- Optional Cursor identity via `/api/auth/cursor` (falls back to guest). Soft-load identity; never crash boot if missing.
- **No password reclaim / takeover** if email auth is ever re-enabled.
- Private publish: only Cursor-signed-in viewers pass the Cursor Apps gate until the user sets **Public**.

### Auth API

- `POST /api/auth/guest` — mint / resume anonymous desk session
- `POST /api/auth/cursor` — Cursor identity or guest fallback
- `POST /api/auth/logout`
- `GET /api/me`
- `POST /api/auth/login|register` → 410 disabled

All `/api/*` must return **JSON** (including 404). Never fall through to SPA HTML for API routes.

## Module pipeline

| Id | Role | Typical providers |
|----|------|-------------------|
| `analyze` | Brief / script analysis | banana, custom, pollinations |
| `plan` | Shot plan | banana, custom, pollinations |
| `assets` | Asset list / refs | banana, custom, pollinations |
| `prompt` | IMAGE_PROMPT + VIDEO_PROMPT (“Skill 提示词”) | banana, custom, pollinations |
| `generate` | Image/video tasks + poll | banana, jimeng, custom, pollinations, `local_motion` |

Endpoints: `POST /api/module/:name`, generate status `GET /api/module/generate/:taskId`.

Shots board: `GET/PUT /api/shots`. Setup: `GET/POST /api/setup`.

## Security rules (hard)

- Provider HTTP only to `ALLOWED_PROVIDER_HOSTS` in `server/security.js` (SSRF). Extend allowlist deliberately.
- Auth + module rate limiters on.
- CORS: exact allowed hosts for the published app origin; credentials as configured.
- Do not store API keys in frontend source or commit plaintext secrets.
- Soft notes (offer only if asked): `/tmp` plaintext at rest, preview stage, XFF trust, ffmpeg concurrency.

## Publish

Use Cursor cloud `publish-app` for slug `marketeam-studio`. Prefer **private** until auth/security clear. After code changes that affect runtime, republish. If Auto-Publish hits hourly limit, user confirms at the agent URL.

Identity for private/team apps: `cursor-cloud-add-app-identity` once; import `cursor/identity` server-side only; never edit generated identity file with real users.

## Extending safely

1. New module: add rail entry in `DeskApp` / rail config, `SetupModal` allowlist, Express route, provider calls, stage modal result shape.
2. New provider host: allowlist + provider adapter + setup UI fields.
3. UI: keep one job per section; motion for hierarchy; avoid purple-default / cream-serif AI clichés per project design rules.
4. After auth or routing changes: verify `/api/health`, `/api/auth/login` returns JSON, desk session survives reload.

## Debug checklist

| Symptom | Check |
|---------|--------|
| Login 404 / non-JSON | API not booted; SPA catch-all eating `/api`; start cmd missing `tsx` import |
| Register “邮箱已注册” | Existing user; no reclaim — use login or new email |
| Outsiders can’t open app | Still Private — user Publish Settings → Public |
| Generate fails host | Host not in SSRF allowlist |
| Lost users/keys after publish | Expected: `/tmp` store is ephemeral |

## Out of scope for this skill

- Re-adding account reclaim / password overwrite by Cursor subject
- Forcing public visibility past security review
- Writing exploit PoCs against the desk
---

# Agent checklist

When modifying this system:

- [ ] Preserve no-reclaim auth
- [ ] Keep `/api` JSON 404 handler
- [ ] Desk results stay modal; rail stays graph-scroll
- [ ] Security allowlist updated if new egress
- [ ] Commit on feature branch `cursor/<name>-7f85`, push, ManagePullRequest
- [ ] Republish `marketeam-studio` if runtime changed
