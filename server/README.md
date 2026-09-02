# SmartyAI GLM Proxy

This service keeps the Bedrock Mantle provider key outside the Electron application. It manages email/password users, MongoDB subscriptions, API keys, and server-side chat quotas, then exposes the OpenAI-compatible route expected by the desktop client.

## Configure

Set every value shown in `.env.example` in the deployment platform's secret/configuration system. Do not commit a populated `.env` file.

The normal product flow is:

1. Register or log in with `POST /api/auth/register` or `POST /api/auth/login`.
2. Store the returned JWT and API key securely in the desktop app.
3. Purchase a plan with `POST /api/subscription/purchase`.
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
- `POST /api/subscription/purchase`
- `POST /v1/chat/completions`

The legacy OTP endpoints return `410 Gone` and are no longer used.

Deploy behind TLS. Configure the desktop app with the public base URL ending in `/v1` and a user access token. The provider credential must exist only in this service's environment.