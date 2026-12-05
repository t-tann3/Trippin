import { randomUUID } from "crypto";
import { formatMoney } from "@/lib/format";
import { loadLedgerText, saveLedgerText } from "./persist";
import { computeBalances, openCents, simplifyBalances } from "./ledger";
import { seedTrips } from "./seed";
import {
  CATEGORY_IDS,
  type Category,
  type LedgerSnapshot,
  type CardCheckout,
  type Member,
  type Settlement,
  type Trip,
  type TripView,
} from "./types";

type Db = { trips: Trip[] };

export class LedgerError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function read(): Promise<Db> {
  let raw: string | null;
  try {
    raw = await loadLedgerText();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The ledger could not be opened.";
    throw new LedgerError(500, message);
  }
  if (raw === null) {
    const db = { trips: seedTrips() };
    await write(db);
    return db;
  }

  const parsed = JSON.parse(raw) as Db;
  if (!parsed || !Array.isArray(parsed.trips)) {
    throw new LedgerError(500, "The ledger file is unreadable.");
  }
  for (const trip of parsed.trips) ensureTrip(trip);
  return parsed;
}

function ensureTrip(trip: Trip) {
  if (!Array.isArray(trip.notices)) trip.notices = [];
  if (!Array.isArray(trip.checkouts)) trip.checkouts = [];
  if (!Array.isArray(trip.settlements)) trip.settlements = [];
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function pushSettlement(trip: Trip, settlement: Settlement) {
  trip.settlements.push(settlement);
  const remaining = openCents(computeBalances(trip));
  trip.notices.push({
    id: randomUUID(),
    settlementId: settlement.id,
    actorId: settlement.from,
    amountCents: settlement.amountCents,
    openCents: remaining,
    date: settlement.date,
    seenBy: [],
    text: `${memberName(trip, settlement.from)} paid ${memberName(trip, settlement.to)} ${formatMoney(settlement.amountCents)}. Still open ${formatMoney(remaining)}.`,
  });
}

async function write(db: Db) {
  try {
    await saveLedgerText(JSON.stringify(db, null, 2));
  } catch (error) {
    if (error instanceof LedgerError) throw error;
    const message = error instanceof Error ? error.message : "The ledger could not be saved.";
    throw new LedgerError(500, message);
  }
}

function toView(trip: Trip): TripView {
  const balances = computeBalances(trip);
  return {
    trip,
    totalCents: trip.expenses.reduce((sum, expense) => sum + expense.amountCents, 0),
    openCents: openCents(balances),
    balances,
    suggestions: simplifyBalances(balances),
  };
}

function snapshot(db: Db, focusId?: string): LedgerSnapshot {
  return { trips: db.trips.map(toView), focusId };
}

function requireTrip(db: Db, tripId: string): Trip {
  const trip = db.trips.find((item) => item.id === tripId);
  if (!trip) throw new LedgerError(404, "Trip not found.");
  ensureTrip(trip);
  return trip;
}

function memberName(trip: Trip, memberId: string): string {
  return trip.members.find((member) => member.id === memberId)?.name ?? "Someone";
}

function assertText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string") throw new LedgerError(400, `${label} is required.`);
  const text = value.trim();
  if (!text) throw new LedgerError(400, `${label} is required.`);
  if (text.length > max) throw new LedgerError(400, `${label} is too long.`);
  return text;
}

function assertDate(value: unknown, label: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new LedgerError(400, `${label} should be a date.`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new LedgerError(400, `${label} should be a real date.`);
  }
  return value;
}

function assertCents(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 100_000_000) {
    throw new LedgerError(400, "Enter an amount greater than zero.");
  }
  return value;
}

function memberId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "friend"}-${randomUUID().slice(0, 4)}`;
}

function requireMember(trip: Trip, memberIdValue: unknown, label: string): string {
  if (typeof memberIdValue !== "string" || !trip.members.some((member) => member.id === memberIdValue)) {
    throw new LedgerError(400, `${label} needs to be someone on this trip.`);
  }
  return memberIdValue;
}

export async function listTrips(): Promise<LedgerSnapshot> {
  return snapshot(await read());
}

export async function resetTrips(): Promise<LedgerSnapshot> {
  const db = { trips: seedTrips() };
  await write(db);
  return snapshot(db, db.trips[0]?.id);
}

export async function createTrip(input: {
  name: unknown;
  destination: unknown;
  startDate: unknown;
  endDate: unknown;
  yourName: unknown;
  friends: unknown;
}): Promise<LedgerSnapshot> {
  const name = assertText(input.name, "A trip name", 80);
  const destination = assertText(input.destination, "A destination", 80);
  const startDate = assertDate(input.startDate, "The start date");
  const endDate = assertDate(input.endDate, "The end date");
  if (endDate < startDate) {
    throw new LedgerError(400, "The end date should be on or after the start date.");
  }
  const yourName = assertText(input.yourName, "Your name", 40);
  const friendNames = Array.isArray(input.friends) ? input.friends : [];
  const names = [yourName];
  for (const friend of friendNames) {
    const friendName = assertText(friend, "Each friend name", 40);
    if (names.some((existing) => existing.toLowerCase() === friendName.toLowerCase())) {
      throw new LedgerError(400, `${friendName} is listed twice.`);
    }
    names.push(friendName);
  }

  const members: Member[] = names.map((person, index) => ({
    id: memberId(person),
    name: person,
    isYou: index === 0,
  }));

  const trip: Trip = {
    id: randomUUID(),
    name,
    destination,
    startDate,
    endDate,
    members,
    expenses: [],
    settlements: [],
    notices: [],
    checkouts: [],
  };

  const db = await read();
  db.trips.unshift(trip);
  await write(db);
  return snapshot(db, trip.id);
}

export async function addMember(tripId: string, name: unknown): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const person = assertText(name, "A name", 40);
  if (trip.members.some((member) => member.name.toLowerCase() === person.toLowerCase())) {
    throw new LedgerError(400, `${person} is already on this trip.`);
  }
  trip.members.push({ id: memberId(person), name: person });
  await write(db);
  return snapshot(db, trip.id);
}

export async function addExpense(
  tripId: string,
  input: {
    title: unknown;
    amountCents: unknown;
    paidBy: unknown;
    splitAmong: unknown;
    category: unknown;
    date: unknown;
    note: unknown;
  },
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const title = assertText(input.title, "A title", 80);
  const amountCents = assertCents(input.amountCents);
  const paidBy = requireMember(trip, input.paidBy, "Who paid");
  if (!Array.isArray(input.splitAmong) || input.splitAmong.length === 0) {
    throw new LedgerError(400, "Choose at least one person to split with.");
  }
  const splitAmong = input.splitAmong.map((memberIdValue) =>
    requireMember(trip, memberIdValue, "The split"),
  );
  if (new Set(splitAmong).size !== splitAmong.length) {
    throw new LedgerError(400, "Someone is listed twice in the split.");
  }
  if (typeof input.category !== "string" || !CATEGORY_IDS.includes(input.category as Category)) {
    throw new LedgerError(400, "Choose a category.");
  }
  const date = assertDate(input.date, "The date");
  const note =
    input.note === undefined || input.note === null || input.note === ""
      ? undefined
      : assertText(input.note, "The note", 140);

  trip.expenses.push({
    id: randomUUID(),
    title,
    amountCents,
    paidBy,
    splitAmong,
    category: input.category as Category,
    date,
    note,
  });
  await write(db);
  return snapshot(db, trip.id);
}

export async function removeExpense(tripId: string, expenseId: string): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const before = trip.expenses.length;
  trip.expenses = trip.expenses.filter((expense) => expense.id !== expenseId);
  if (trip.expenses.length === before) throw new LedgerError(404, "Expense not found.");
  await write(db);
  return snapshot(db, trip.id);
}

export async function addSettlement(
  tripId: string,
  input: { from: unknown; to: unknown; amountCents: unknown; note: unknown },
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const from = requireMember(trip, input.from, "Who paid");
  const to = requireMember(trip, input.to, "Who received it");
  if (from === to) throw new LedgerError(400, "A payment needs two different people.");
  const amountCents = assertCents(input.amountCents);
  const note =
    input.note === undefined || input.note === null || input.note === ""
      ? undefined
      : assertText(input.note, "The note", 140);

  pushSettlement(trip, {
    id: randomUUID(),
    from,
    to,
    amountCents,
    date: today(),
    note,
  });
  await write(db);
  return snapshot(db, trip.id);
}

export async function quoteShare(tripId: string, from: unknown, to: unknown) {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const fromId = requireMember(trip, from, "Who is paying");
  const toId = requireMember(trip, to, "Who is paid");
  if (fromId === toId) throw new LedgerError(400, "A payment needs two different people.");
  const suggestion = simplifyBalances(computeBalances(trip)).find(
    (item) => item.fromId === fromId && item.toId === toId,
  );
  if (!suggestion) throw new LedgerError(400, "That share is already settled.");
  return {
    tripName: trip.name,
    fromId,
    toId,
    fromName: memberName(trip, fromId),
    toName: memberName(trip, toId),
    amountCents: suggestion.amountCents,
  };
}

export async function reusableCheckout(
  tripId: string,
  from: string,
  to: string,
  amountCents: number,
): Promise<CardCheckout | null> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const matches = trip.checkouts.filter(
    (item) =>
      item.status === "open" && item.from === from && item.to === to && item.amountCents === amountCents,
  );
  return matches.at(-1) ?? null;
}

export async function saveCheckout(tripId: string, checkout: CardCheckout) {
  const db = await read();
  const trip = requireTrip(db, tripId);
  trip.checkouts.push(checkout);
  await write(db);
}

export async function applyPaidCheckout(input: {
  tripId: string;
  fromId: string;
  toId: string;
  amountCents: number;
  sessionId: string;
}): Promise<"applied" | "duplicate"> {
  const db = await read();
  const trip = db.trips.find((item) => item.id === input.tripId);
  if (!trip) throw new LedgerError(404, "Trip not found.");
  ensureTrip(trip);
  if (trip.settlements.some((settlement) => settlement.stripeSessionId === input.sessionId)) {
    return "duplicate";
  }
  const from = requireMember(trip, input.fromId, "Who paid");
  const to = requireMember(trip, input.toId, "Who received it");
  if (from === to) throw new LedgerError(400, "A payment needs two different people.");
  const amountCents = assertCents(input.amountCents);
  const hold = trip.checkouts.find((item) => item.sessionId === input.sessionId);
  if (hold) hold.status = "paid";
  else {
    trip.checkouts.push({ sessionId: input.sessionId, from, to, amountCents, status: "paid" });
  }
  pushSettlement(trip, {
    id: randomUUID(),
    from,
    to,
    amountCents,
    date: today(),
    note: "Card",
    stripeSessionId: input.sessionId,
  });
  await write(db);
  return "applied";
}

export async function markCheckoutFailed(sessionId: string) {
  const db = await read();
  for (const trip of db.trips) {
    ensureTrip(trip);
    const hold = trip.checkouts.find((item) => item.sessionId === sessionId);
    if (!hold || hold.status === "paid") continue;
    hold.status = "failed";
    await write(db);
    return;
  }
}

export async function markNoticesSeen(tripId: string, memberId: unknown): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const viewer = requireMember(trip, memberId, "Who is looking");
  for (const notice of trip.notices) {
    if (!notice.seenBy.includes(viewer)) notice.seenBy.push(viewer);
  }
  await write(db);
  return snapshot(db, trip.id);
}

export async function removeSettlement(tripId: string, settlementId: string): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const before = trip.settlements.length;
  trip.settlements = trip.settlements.filter((settlement) => settlement.id !== settlementId);
  if (trip.settlements.length === before) throw new LedgerError(404, "Payment not found.");
  trip.notices = trip.notices.filter((notice) => notice.settlementId !== settlementId);
  await write(db);
  return snapshot(db, trip.id);
}
