# Tiger WiFi Voucher

A Tanzania-focused Wi-Fi voucher management platform. This repository starts with a secure Node.js API and lightweight admin/customer web interface.

## Features in this starter
- Admin login using bcrypt password hashing and JWT.
- Plans and secure random voucher generation.
- Voucher status and sales summary endpoints.
- Customer plan catalogue and simulated payment flow for development.
- MikroTik RouterOS and mobile-money provider adapter boundaries.
- SQLite database for local development.

## Requirements
- Node.js 20+
- npm

## Run locally
1. Copy `.env.example` to `.env` and set a long random `JWT_SECRET` and admin credentials.
2. Run `npm install`.
3. Run `npm run seed` to create the initial admin and sample plans.
4. Run `npm start`.
5. Open http://localhost:3000

Default seed admin is configured through `ADMIN_EMAIL` and `ADMIN_PASSWORD`; change these before running. Never commit `.env`.

## API
- `POST /api/auth/login`
- `GET /api/admin/summary` (admin)
- `GET/POST /api/admin/plans` (admin)
- `GET/POST /api/admin/vouchers` (admin)
- `GET /api/plans` (public)
- `POST /api/payments/initiate` (development simulation only)

## Integrations
Set `MIKROTIK_MODE=mock` for local development. Real RouterOS access requires a reachable router and credentials configured in environment variables. Payment providers require approved merchant accounts, API credentials, callback URLs, and provider-specific verification. The included payment flow is explicitly a development simulation, not live mobile-money processing.

## Production checklist
Use HTTPS, a managed PostgreSQL database, secure secret storage, backups, provider webhook signature verification, RouterOS least-privilege credentials, monitoring, and end-to-end tests before accepting real payments.
