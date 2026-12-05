"use client";

import { useState, type ReactNode } from "react";
import type { Category, Trip } from "@/server/types";
import { CATEGORY_IDS } from "@/server/types";
import { addDaysISO, categoryLabel, todayISO } from "@/lib/format";

export type ExpenseDraft = {
  title: string;
  amount: string;
  paidBy: string;
  splitAmong: string[];
  category: Category;
  date: string;
  note: string;
};

export type TripDraft = {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  yourName: string;
  friends: string[];
};

export type SettleDraft = {
  from: string;
  to: string;
  amount: string;
  note: string;
};

function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="sheet-root">
      <button className="sheet-backdrop" type="button" aria-label="Close" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-head">
          <h2 id="sheet-title">{title}</h2>
          <button className="btn btn-ghost btn-small" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ExpenseSheet({
  trip,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  trip: Trip;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: ExpenseDraft) => void;
}) {
  const you = trip.members.find((member) => member.isYou) ?? trip.members[0];
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(you?.id ?? "");
  const [splitAmong, setSplitAmong] = useState(trip.members.map((member) => member.id));
  const [category, setCategory] = useState<Category>("food");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");

  return (
    <Sheet title="Add an expense" onClose={onClose}>
      <form
        className="fields"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ title, amount, paidBy, splitAmong, category, date, note });
        }}
      >
        {error ? <p className="banner">{error}</p> : null}
        <label className="field">
          What was it
          <input value={title} onChange={(event) => setTitle(event.target.value)} autoFocus required />
        </label>
        <label className="field">
          Amount
          <span className="money-field">
            <span aria-hidden="true">$</span>
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              aria-label="Amount in dollars"
              required
            />
          </span>
        </label>
        <div className="field">
          Category
          <div className="seg" role="group" aria-label="Category">
            {CATEGORY_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={category === id ? "is-on" : ""}
                aria-pressed={category === id}
                onClick={() => setCategory(id)}
              >
                {categoryLabel(id)}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          Who paid
          <select value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>
            {trip.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="field">
          <legend>Who shares it</legend>
          <div className="checks">
            {trip.members.map((member) => (
              <label key={member.id} className="check">
                <input
                  type="checkbox"
                  checked={splitAmong.includes(member.id)}
                  onChange={() =>
                    setSplitAmong((current) =>
                      current.includes(member.id)
                        ? current.filter((id) => id !== member.id)
                        : [...current, member.id],
                    )
                  }
                />
                {member.name}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className="field">
          Note
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" />
        </label>
        <div className="sheet-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Add expense"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function SettleSheet({
  trip,
  initialFrom,
  initialTo,
  initialAmount,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  trip: Trip;
  initialFrom: string;
  initialTo: string;
  initialAmount: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: SettleDraft) => void;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [amount, setAmount] = useState(initialAmount);
  const [note, setNote] = useState("");

  return (
    <Sheet title="Record a payment" onClose={onClose}>
      <form
        className="fields"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ from, to, amount, note });
        }}
      >
        {error ? <p className="banner">{error}</p> : null}
        <p className="muted">This updates the tally. Nobody is charged.</p>
        <label className="field">
          Who paid
          <select value={from} onChange={(event) => setFrom(event.target.value)}>
            {trip.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Who received it
          <select value={to} onChange={(event) => setTo(event.target.value)}>
            {trip.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Amount
          <span className="money-field">
            <span aria-hidden="true">$</span>
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              aria-label="Amount in dollars"
              autoFocus
              required
            />
          </span>
        </label>
        <label className="field">
          Note
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" />
        </label>
        <div className="sheet-actions">
          <button className="btn btn-primary" type="submit" disabled={busy || trip.members.length < 2}>
            {busy ? "Saving…" : "Record payment"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export function TripSheet({
  busy,
  error,
  onClose,
  onSubmit,
}: {
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: TripDraft) => void;
}) {
  const start = todayISO();
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(start);
  const [endDate, setEndDate] = useState(addDaysISO(start, 3));
  const [yourName, setYourName] = useState("Alex");
  const [friends, setFriends] = useState("");

  return (
    <Sheet title="New trip" onClose={onClose}>
      <form
        className="fields"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({
            name,
            destination,
            startDate,
            endDate,
            yourName,
            friends: friends
              .split("\n")
              .map((friend) => friend.trim())
              .filter(Boolean),
          });
        }}
      >
        {error ? <p className="banner">{error}</p> : null}
        <label className="field">
          Trip name
          <input value={name} onChange={(event) => setName(event.target.value)} autoFocus required />
        </label>
        <label className="field">
          Destination
          <input
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            placeholder="Lisbon"
            required
          />
        </label>
        <label className="field">
          Starts
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
        </label>
        <label className="field">
          Ends
          <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
        </label>
        <label className="field">
          Your name
          <input value={yourName} onChange={(event) => setYourName(event.target.value)} required />
        </label>
        <label className="field">
          Friends, one name per line
          <textarea
            rows={4}
            value={friends}
            onChange={(event) => setFriends(event.target.value)}
            placeholder={"Maya\nJon"}
          />
        </label>
        <div className="sheet-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Create trip"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
