# Job Grid — Full-Stack Job Automation & Tracking Platform

A full-stack job discovery, autofill, and application pipeline platform combining **React 18 + Vite 6 + Tailwind CSS v4 + Three.js/R3F**, a hardened **Express 5 + SQLite (`better-sqlite3`, WAL mode)** REST API, and a **Chrome Extension (Manifest V3)**.

---

## Architecture Overview

```text
auto apply/
├── server/                        # Express 5 + SQLite (WAL) API
│   ├── index.js                   # Thin entrypoint (fail-closed env check, DB init, listen)
│   ├── .env.example               # Safe runtime config template
│   ├── src/
│   │   ├── app.js                 # Security headers, probe shield, CORS, cookies, CSRF guard, sanitizers, routes
│   │   ├── config/env.js          # Fail-closed JWT_SECRET, origin & extension allowlists
│   │   ├── db/                    # SQLite connection (WAL, FK=ON), schema.sql & safe migrations
│   │   ├── middlewares/           # auth, csrf, ownership, probeGuard, rateLimit, sanitize, securityHeaders, upload
│   │   ├── models/                # 100% parameterized SQLite repositories
│   │   ├── services/              # Multi-ATS aggregator, ATS matcher, formula-safe CSV export
│   │   ├── validators/            # Strict server-side request validation
│   │   ├── controllers/           # Auth, Profile, Jobs, Applications, AI, Security
│   │   ├── routes/                # Express routers mounted under /api/*
│   │   └── utils/                 # Zero-dep cookie parser, HTML/URL/magic-byte security helpers
│   └── tests/                     # node:test security & integration suites
├── website/                       # React 18 + Vite 6 + Tailwind CSS v4 + Three.js/R3F
│   └── src/
│       ├── config/theme.jsx       # Persistent Light Editorial / Obsidian Dark theme
│       ├── services/api.js        # HttpOnly cookie + X-Requested-With fetch wrapper
│       ├── components/            # Navbar, Footer, DemoShowcase, AiCoreSyncModal, 3D scene
│       ├── layouts/               # AuthLayout, DashboardLayout
│       └── features/              # auth, landing, dashboard, jobs, applications, profile, security, info
└── extension/                     # Chrome Manifest V3 autofill assistant
    ├── background/service-worker.js
    ├── content/                   # LinkedIn & Naukri autofill content scripts
    ├── popup/
    └── utils/storage.js           # chrome.storage.session JWT storage
```

---

## Security Controls

| Control | Implementation |
| :--- | :--- |
| **Input Validation** | Strict server-side validators (`server/src/validators/`) check types, lengths, email format, `http(s)` URL schemes, and status allowlists. |
| **Input Sanitization** | Iterative HTML tag stripping, control-char filtering, prototype-pollution key blocking (`__proto__`, `constructor`, `prototype`), and 100 KB payload limits. |
| **Authentication & Sessions** | `bcryptjs` (cost 12) with timing-safe dummy hash check, uniform `401` errors, `HS256` JWTs with `jti`, dual `HttpOnly; SameSite` cookie + `Bearer` support (for Chrome MV3), and immediate SHA-256 token revocation on `POST /api/auth/logout`. |
| **CSRF & CORS Protection** | `Origin` / `Referer` / `Sec-Fetch-Site` + `X-Requested-With: XMLHttpRequest` cookie CSRF guard; blocks `Origin: null` and unlisted cross-origin requests. |
| **Private Resume Vault** | `multer.memoryStorage()` with magic-byte verification (PDF `%PDF-`, DOC OLE2, DOCX OOXML), UUID filenames stored privately (no static `/uploads` mount), served only via authenticated `GET /api/profile/resume/download`. |
| **Authorization** | Server-side ownership checks (`verifyApplicationOwnership`) enforce `400`/`404`/`403` isolation across all application mutations and exports. |
| **Admin Isolation** | Public site exposes **zero** live security telemetry or admin links. Operator console lives privately at `/admin/login` → `/admin` (protected by `requireAdmin`, `401` anonymous / `403` regular user). |
| **Probe Shield & Telemetry** | Blocks and logs `/.env`, `/.git`, `/wp-admin`, traversal, and credential probes using salted SHA-256 IP hashes only. Visible exclusively inside `/admin`. |
| **Database & CSV Safety** | 100% parameterized SQLite queries (`?` bindings), `WAL` mode, `foreign_keys = ON`, and RFC-4180 CSV export neutralizing formula-injection prefixes (`=`, `+`, `-`, `@`). |
| **HTTP Headers & Rate Limits** | Helmet strict API CSP (`default-src 'none'`), `X-Frame-Options: DENY`, `nosniff`, HSTS in production, `x-powered-by` disabled, and bounded rate limiters across API, auth, upload, and AI routes. |

---

## Local Setup

```bash
# 1. Backend API (port 3001)
cd server
npm install
npm test      # Run security & integration test suite
npm start

# 2. Frontend Web App (port 5173)
cd website
npm install
npm run dev
```

### Chrome Extension (Optional)
Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/`.
