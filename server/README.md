# SmartyAI GLM Proxy

## Desktop downloads

Set `MAC_DOWNLOAD_URL` to a public HTTPS artifact when releases are hosted outside the backend. The stable `/api/downloads/latest/mac` endpoint redirects to that URL, so frontend download links do not need to change when the object is replaced. If the variable is unset, the backend serves the versioned DMG from `DOWNLOADS_DIR`.

Current S3 target:

```text
s3://smartyai-downloads-807857683817/smartyAi.dmg
https://smartyai-downloads-807857683817.s3.ap-southeast-2.amazonaws.com/smartyAi.dmg
```

Uploading requires an authorized AWS IAM role or credentials. Public bucket access only permits downloads and does not authorize uploads.

This service keeps the Bedrock Mantle provider key outside the Electron application. It manages email/password users, MongoDB subscriptions, API keys, and server-side chat quotas, then exposes the OpenAI-compatible route expected by the desktop client.

## Configure

Set every value shown in `.env.example` in the deployment platform's secret/configuration system. Do not commit a populated `.env` file.

For Render, use `server` as the Root Directory and either deploy the included Dockerfile or use:

- Build Command: `npm ci`
- Start Command: `npm start`

Add `BEDROCK_MANTLE_API_KEY` under **Environment** as a secret environment variable. Render injects it when the service starts; it is intentionally not available to or embedded in the Docker build. Also configure `MONGODB_URI`, `JWT_SECRET`, and the other production values from `.env.example`. After changing a secret, redeploy or restart the service so the new runtime environment is loaded.

The normal product flow is:

1. Register or log in with `POST /api/auth/register` or `POST /api/auth/login`.
2. Store the returned JWT and API key securely in the desktop app.
3. Create a Razorpay order with `POST /api/payment/create-order` and verify checkout with `POST /api/payment/verify`.
4. Call `POST /v1/chat/completions` with either `Authorization: Bearer <jwt>` or `x-api-key: <api-key>`.

OIDC validation remains available when `OIDC_ISSUER`, `OIDC_AUDIENCE`, and `OIDC_JWKS_URL` are configured.

## Run

```bash
npm ci
npm start
```

The service exposes:

- `GET /health`
- `GET /api/plans`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/api-key`
- `GET /api/auth/me`
- `POST /api/payment/create-order`
- `POST /api/payment/verify`
- `GET /api/payment/history`
- `POST /api/payment/webhook`
- `GET /api/admin/billing`
- `POST /v1/chat/completions`

The legacy OTP endpoints return `410 Gone` and are no longer used.

Deploy behind TLS. Configure the desktop app with the public base URL ending in `/v1` and a user access token. The provider credential must exist only in this service's environment.

## Razorpay production setup

Set these Render environment variables and redeploy the backend:

```text
RAZORPAY_KEY_ID=rzp_live_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=<a separate random secret with at least 16 characters>
ADMIN_EMAILS=<comma-separated owner account emails>
```

`ADMIN_EMAILS` accounts use the normal SmartyAI email/password login. Admin APIs reject API-key authentication and return `403` for users outside the allowlist. Keep a strong production `JWT_SECRET`; the server refuses to enable admin access with its development default.

In Razorpay Dashboard, add this webhook URL:

```text
https://bhavishya.site/api/payment/webhook
```

Use the same value entered as `RAZORPAY_WEBHOOK_SECRET` in Render. Enable `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, and `refund.processed`. Subscription events can also be enabled for audit visibility, but current SmartyAI plans are one-time time-limited access purchases and do not auto-renew.

Webhook signatures are checked against the exact raw request body. Every event ID is idempotently recorded in MongoDB `payment_events`; failed processing returns a non-2xx response so Razorpay can retry. The owner-only frontend route `/dashboard/admin` shows payments, failure reasons, webhook outcomes, access expiries, CSV export, and downloadable payment receipts. These receipts are not GST tax invoices.