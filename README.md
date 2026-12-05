# Trippin

A Next.js interface and Node.js ledger for friends splitting the cost of a group trip.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Layout

- `src/app` — the trip board
- `src/app/api` — Node route handlers for trips, expenses, members, and payments
- `src/server` — balance math and the JSON ledger at `data/ledger.json`

Recording a payment updates who owes whom. It does not charge a card.

Lisbon, Yosemite, and Tokyo start as sample trips. Add an expense, record a suggested payment, or start a new trip. Restore samples from the sidebar to get the original numbers back.
