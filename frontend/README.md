# SmartyAI Customer Frontend

Separate customer-facing website and account dashboard for SmartyAI, built with Next.js App Router, TypeScript, Tailwind CSS, and Lucide icons.

## Run locally

Requirements: Node.js 20+ and the SmartyAI Express backend.

```bash
cp .env.example .env.local
npm ci
npm run dev
```

The default frontend is `http://localhost:3000`; the default backend is `http://localhost:8080`.

## Environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Public base URL of the Express service, without a trailing slash |
| `NEXT_PUBLIC_SITE_URL` | Canonical public website origin used for metadata, robots, and sitemap |

No AI provider credentials belong in this application. Provider secrets remain in the server environment.

## Backend binding

The frontend uses only current backend operations:

- public plan retrieval;
- email/password registration and login;
- authenticated account, plan, usage, API key, and payment-status reads;
- authenticated resume extraction and job-description context reads;
- manual development plan activation;
- downloadable artifacts served by the Express backend.

Resume extraction responses and job descriptions are stored in the authenticated user profile by the Express backend and displayed in the User profile dashboard tab. The desktop app also keeps OS-backed encrypted local copies for offline operation. API key rotation/revocation, browser-side profile editing, password reset, invoices, refunds, and production checkout are not currently exposed.

## Authentication note

The current Express API returns bearer JWTs and does not support cookie sessions. This frontend stores the JWT in browser `localStorage` for compatibility. Before a public production launch, migrate to secure HTTP-only cookies or a server-managed session and add CSRF/session controls in the backend.

## Checks

```bash
npm run lint
npm run build
```
