import { randomBytes, randomUUID } from "crypto";
import { formatMoney } from "@/lib/format";
import { loadLedgerText, saveLedgerText } from "./persist";
import { computeBalances, openCents, simplifyBalances } from "./ledger";
import { seedTrips } from "./seed";
import {
  CATEGORY_IDS,
  type Category,
  type LedgerSnapshot,
  type Account,
  type CardCheckout,
  type Member,
  type PublicAccount,
  type Settlement,
  type Trip,
  type TripView,
} from "./types";

type Db = { trips: Trip[]; users: Account[] };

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
    const db = { trips: seedTrips(), users: [] };
    await write(db);
    return db;
  }

  const parsed = JSON.parse(raw) as Db;
  if (!parsed || !Array.isArray(parsed.trips)) {
    throw new LedgerError(500, "The ledger file is unreadable.");
  }
  if (!Array.isArray(parsed.users)) parsed.users = [];
  let dirty = false;
  for (const trip of parsed.trips) {
    if (ensureTrip(trip)) dirty = true;
  }
  if (dirty) await write(parsed);
  return parsed;
}

function ensureTrip(trip: Trip): boolean {
  let dirty = false;
  if (!Array.isArray(trip.notices)) trip.notices = [];
  if (!Array.isArray(trip.checkouts)) trip.checkouts = [];
  if (!Array.isArray(trip.settlements)) trip.settlements = [];
  if (!trip.joinCode) {
    trip.joinCode = randomBytes(3).toString("hex");
    dirty = true;
  }
  return dirty;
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

function snapshot(db: Db, userId: string, focusId?: string): LedgerSnapshot {
  const trips = db.trips.filter((trip) => trip.members.some((member) => member.userId === userId));
  return { trips: trips.map(toView), focusId };
}

function requireUserOnTrip(trip: Trip, userId: string): Member {
  const member = trip.members.find((item) => item.userId === userId);
  if (!member) throw new LedgerError(403, "You are not on this trip.");
  return member;
}

function publicAccount(account: Account): PublicAccount {
  return { id: account.id, name: account.name, email: account.email };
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

export async function listTrips(userId: string): Promise<LedgerSnapshot> {
  return snapshot(await read(), userId);
}

export async function findAccount(userId: string): Promise<PublicAccount | null> {
  const db = await read();
  const account = db.users.find((item) => item.id === userId);
  return account ? publicAccount(account) : null;
}

export async function accountByEmail(email: string): Promise<Account | null> {
  const db = await read();
  return db.users.find((item) => item.email === email.toLowerCase()) ?? null;
}

export async function createAccount(input: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<PublicAccount> {
  const db = await read();
  const email = input.email.toLowerCase();
  if (db.users.some((item) => item.email === email)) {
    throw new LedgerError(409, "An account with that email already exists.");
  }
  const account: Account = {
    id: randomUUID(),
    name: input.name,
    email,
    passwordHash: input.passwordHash,
  };
  db.users.push(account);
  await write(db);
  return publicAccount(account);
}

export async function joinTrip(code: unknown, userId: string): Promise<LedgerSnapshot> {
  const db = await read();
  const account = db.users.find((item) => item.id === userId);
  if (!account) throw new LedgerError(401, "Create an account or log in to continue.");
  if (typeof code !== "string" || !code.trim()) throw new LedgerError(400, "Enter a join code.");
  const trip = db.trips.find((item) => item.joinCode === code.trim().toLowerCase());
  if (!trip) throw new LedgerError(404, "That join code does not match a trip.");
  ensureTrip(trip);
  if (trip.members.some((member) => member.userId === userId)) return snapshot(db, userId, trip.id);
  const sameName = trip.members.find(
    (member) => !member.userId && member.name.toLowerCase() === account.name.toLowerCase(),
  );
  if (sameName) sameName.userId = userId;
  else {
    trip.members.push({ id: memberId(account.name), name: account.name, userId });
  }
  await write(db);
  return snapshot(db, userId, trip.id);
}

export async function resetTrips(userId: string): Promise<LedgerSnapshot> {
  const current = await read();
  const db = { trips: seedTrips(), users: current.users };
  await write(db);
  return snapshot(db, userId);
}

export async function createTrip(input: {
  name: unknown;
  destination: unknown;
  startDate: unknown;
  endDate: unknown;
  yourName: unknown;
  friends: unknown;
}, userId: string): Promise<LedgerSnapshot> {
  const name = assertText(input.name, "A trip name", 80);
  const destination = assertText(input.destination, "A destination", 80);
  const startDate = assertDate(input.startDate, "The start date");
  const endDate = assertDate(input.endDate, "The end date");
  if (endDate < startDate) {
    throw new LedgerError(400, "The end date should be on or after the start date.");
  }
  const dbForName = await read();
  const account = dbForName.users.find((item) => item.id === userId);
  if (!account) throw new LedgerError(401, "Create an account or log in to continue.");
  const yourName = account.name;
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
    userId: index === 0 ? userId : undefined,
  }));

  const trip: Trip = {
    id: randomUUID(),
    name,
    destination,
    startDate,
    endDate,
    joinCode: randomBytes(3).toString("hex"),
    members,
    expenses: [],
    settlements: [],
    notices: [],
    checkouts: [],
  };

  dbForName.trips.unshift(trip);
  await write(dbForName);
  return snapshot(dbForName, userId, trip.id);
}

export async function addMember(tripId: string, name: unknown, userId: string): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  requireUserOnTrip(trip, userId);
  const person = assertText(name, "A name", 40);
  if (trip.members.some((member) => member.name.toLowerCase() === person.toLowerCase())) {
    throw new LedgerError(400, `${person} is already on this trip.`);
  }
  trip.members.push({ id: memberId(person), name: person });
  await write(db);
  return snapshot(db, userId, trip.id);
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
  userId: string,
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  requireUserOnTrip(trip, userId);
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
  return snapshot(db, userId, trip.id);
}

export async function removeExpense(tripId: string, expenseId: string, userId: string): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  requireUserOnTrip(trip, userId);
  const before = trip.expenses.length;
  trip.expenses = trip.expenses.filter((expense) => expense.id !== expenseId);
  if (trip.expenses.length === before) throw new LedgerError(404, "Expense not found.");
  await write(db);
  return snapshot(db, userId, trip.id);
}

export async function addSettlement(
  tripId: string,
  input: { from: unknown; to: unknown; amountCents: unknown; note: unknown },
  userId: string,
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const you = requireUserOnTrip(trip, userId);
  const from = requireMember(trip, input.from, "Who paid");
  if (from !== you.id) throw new LedgerError(403, "You can only record a payment you made.");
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
  return snapshot(db, userId, trip.id);
}

export async function quoteShare(tripId: string, from: unknown, to: unknown, userId: string) {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const you = requireUserOnTrip(trip, userId);
  const fromId = requireMember(trip, from, "Who is paying");
  if (fromId !== you.id) throw new LedgerError(403, "You can only pay your own share.");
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

export async function markNoticesSeen(
  tripId: string,
  memberId: unknown,
  userId: string,
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  const you = requireUserOnTrip(trip, userId);
  const viewer = requireMember(trip, memberId, "Who is looking");
  if (viewer !== you.id) throw new LedgerError(403, "You can only clear your own notices.");
  for (const notice of trip.notices) {
    if (!notice.seenBy.includes(viewer)) notice.seenBy.push(viewer);
  }
  await write(db);
  return snapshot(db, userId, trip.id);
}

export async function removeSettlement(
  tripId: string,
  settlementId: string,
  userId: string,
): Promise<LedgerSnapshot> {
  const db = await read();
  const trip = requireTrip(db, tripId);
  requireUserOnTrip(trip, userId);
  const before = trip.settlements.length;
  trip.settlements = trip.settlements.filter((settlement) => settlement.id !== settlementId);
  if (trip.settlements.length === before) throw new LedgerError(404, "Payment not found.");
  trip.notices = trip.notices.filter((notice) => notice.settlementId !== settlementId);
  await write(db);
  return snapshot(db, userId, trip.id);
}
