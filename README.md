# Trippin

A Next.js interface and Node.js ledger for friends splitting the cost of a group trip.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Locally the ledger is `data/ledger.json`. Copy `.env.local` values for `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. For local card payments, run `stripe listen --forward-to localhost:3000/api/stripe/webhook` and use the `whsec_...` it prints.

## Deploy on Vercel

The app is a Next.js project. Import the GitHub repo in Vercel and set:

- `STRIPE_SECRET_KEY` — restricted key with Checkout Sessions write
- `STRIPE_WEBHOOK_SECRET` — signing secret from a Dashboard webhook endpoint pointed at `https://<your-domain>/api/stripe/webhook`
- `BLOB_READ_WRITE_TOKEN` — created when you add a Blob store to the project
- `APP_URL` — optional, the public `https://` origin Checkout should return to

Subscribe the webhook to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed`.

On Vercel the ledger is a private Blob object, not the local file. Sample reset is off in production. A trip with no bill can set one amount, split across everyone.

## Layout

- `src/app` — the trip board
- `src/app/api` — route handlers for trips, the bill, payments, and Stripe
- `src/server` — balance math and the ledger
