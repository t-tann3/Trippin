"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import {
  // categoryLabel,
  formatDay,
  formatMoney,
  formatRange,
  todayISO,
  initials,
  memberColor,
  parseDollars,
  tripStatus,
  yourBalancePhrase,
} from "@/lib/format";
import type { LedgerSnapshot, Suggestion, Trip, TripNotice, TripView } from "@/server/types";
import { SettleSheet, TripSheet } from "@/components/sheets";
import type { SettleDraft, TripDraft } from "@/components/sheets";
// import { ExpenseSheet } from "@/components/sheets";
// import type { Expense, ExpenseDraft } from "@/components/sheets";

type Panel = "expense" | "settle" | "trip" | null;

function nameOf(trip: Trip, memberId: string) {
  return trip.members.find((member) => member.id === memberId)?.name ?? "Someone";
}

function yourNet(view: TripView, userId: string) {
  const you = view.trip.members.find((member) => member.userId === userId);
  if (!you) return null;
  return view.balances.find((balance) => balance.memberId === you.id)?.netCents ?? 0;
}

function balanceClass(cents: number) {
  if (cents > 0) return "is-owed";
  if (cents < 0) return "is-owe";
  return "is-even";
}

function balanceHeadline(cents: number | null) {
  if (cents === null) return { label: "Your balance", value: "—", tone: "" };
  if (cents > 0) return { label: "You're owed", value: formatMoney(cents), tone: "is-owed" };
  if (cents < 0) return { label: "You owe", value: formatMoney(Math.abs(cents)), tone: "is-owe" };
  return { label: "You're square", value: formatMoney(0), tone: "is-even" };
}

// Ongoing expenses are parked. The trip is one bill, not a running tab.
// function splitPhrase(trip: Trip, expense: Expense) {
//   if (expense.splitAmong.length === trip.members.length) return "split with everyone";
//   return `split with ${expense.splitAmong.map((id) => nameOf(trip, id)).join(", ")}`;
// }

export function TripBoard({
  account,
  onSignedOut,
}: {
  account: { id: string; name: string; email: string };
  onSignedOut: () => void;
}) {
  const [trips, setTrips] = useState<TripView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stripe, setStripe] = useState<{ checkout: boolean; webhook: boolean } | null>(null);
  const [friendName, setFriendName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billPayer, setBillPayer] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const seenRequest = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [data, connectionStatus] = await Promise.all([
        api<LedgerSnapshot>("/api/trips"),
        api<{ checkout: boolean; webhook: boolean }>("/api/stripe").catch(() => ({
          checkout: false,
          webhook: false,
        })),
      ]);
      setStripe(connectionStatus);
      setTrips(data.trips);
      setSelectedId(
        (current) => current && data.trips.some((view) => view.trip.id === current)
          ? current
          : (data.trips[0]?.trip.id ?? null),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not open the ledger.";
      if (message.includes("log in")) {
        onSignedOut();
        return;
      }
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [onSignedOut]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    if (checkout !== "success" && checkout !== "cancel") return;
    const timeout = window.setTimeout(() => {
      setNotice(
        checkout === "success"
          ? "Stripe has the payment. The trip updates when it confirms."
          : "Checkout was canceled. Nothing was charged.",
      );
      window.history.replaceState(null, "", "/");
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await api<LedgerSnapshot>("/api/trips");
      setTrips(data.trips);
      setSelectedId((current) =>
        current && data.trips.some((view) => view.trip.id === current)
          ? current
          : (data.trips[0]?.trip.id ?? null),
      );
    } catch {
      // Keep the last tally on screen if a refresh misses.
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden || busy) return;
      void refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [refresh, busy]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  function commit(data: LedgerSnapshot, message?: string) {
    setTrips(data.trips);
    setSelectedId((current) => {
      if (data.focusId && data.trips.some((view) => view.trip.id === data.focusId)) return data.focusId;
      if (current && data.trips.some((view) => view.trip.id === current)) return current;
      return data.trips[0]?.trip.id ?? null;
    });
    setPanel(null);
    setActionError(null);
    setFriendName("");
    if (message) setNotice(message);
  }

  async function mutate(path: string, init: RequestInit | undefined, message?: string) {
    setBusy(true);
    setActionError(null);
    try {
      const data = await api<LedgerSnapshot>(path, init);
      commit(data, message);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The ledger could not save that.");
    } finally {
      setBusy(false);
    }
  }

  const selected = trips.find((view) => view.trip.id === selectedId) ?? null;

  // async function onCreateExpense(draft: ExpenseDraft) {
  //   if (!selected) return;
  //   const amountCents = parseDollars(draft.amount);
  //   if (amountCents === null) {
  //     setActionError("Enter an amount like 24.50.");
  //     return;
  //   }
  //   await mutate(
  //     `/api/trips/${selected.trip.id}/expenses`,
  //     {
  //       method: "POST",
  //       body: JSON.stringify({
  //         title: draft.title,
  //         amountCents,
  //         paidBy: draft.paidBy,
  //         splitAmong: draft.splitAmong,
  //         category: draft.category,
  //         date: draft.date,
  //         note: draft.note.trim() || undefined,
  //       }),
  //     },
  //     "Expense added.",
  //   );
  // }

  async function onRecord(draft: { from: string; to: string; amountCents: number; note?: string }) {
    if (!selected) return;
    await mutate(`/api/trips/${selected.trip.id}/settlements`, {
      method: "POST",
      body: JSON.stringify(draft),
    });
  }

  async function onPay(from: string, to: string) {
    if (!selected) return;
    setBusy(true);
    setActionError(null);
    try {
      const data = await api<{ url: string }>(`/api/trips/${selected.trip.id}/checkout`, {
        method: "POST",
        body: JSON.stringify({ from, to }),
      });
      window.location.assign(data.url);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Stripe could not start checkout.");
      setBusy(false);
    }
  }

  async function onSettle(draft: SettleDraft) {
    if (!selected) return;
    const you = selected.trip.members.find((member) => member.userId === account.id);
    if (!you) {
      setActionError("You are not on this trip.");
      return;
    }
    const amountCents = parseDollars(draft.amount);
    if (amountCents === null) {
      setActionError("Enter an amount like 24.50.");
      return;
    }
    await onRecord({
      from: you.id,
      to: draft.to,
      amountCents,
      note: draft.note.trim() || undefined,
    });
  }

  async function onSetBill(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const amountCents = parseDollars(billAmount);
    if (amountCents === null) {
      setActionError("Enter an amount like 1200.00.");
      return;
    }
    const you = selected.trip.members.find((member) => member.userId === account.id);
    const payerOnTrip = selected.trip.members.some((member) => member.id === billPayer);
    const paidBy = payerOnTrip ? billPayer : you?.id || selected.trip.members[0]?.id;
    if (!paidBy) return;
    await mutate(
      `/api/trips/${selected.trip.id}/expenses`,
      {
        method: "POST",
        body: JSON.stringify({
          title: `${selected.trip.destination} trip`,
          amountCents,
          paidBy,
          splitAmong: selected.trip.members.map((member) => member.id),
          category: "stay",
          date: todayISO(),
          note: "One bill for the trip",
        }),
      },
      "The bill is set.",
    );
    setBillAmount("");
  }

  async function onCreateTrip(draft: TripDraft) {
    await mutate(
      "/api/trips",
      { method: "POST", body: JSON.stringify(draft) },
      "Trip created.",
    );
  }

  async function onJoin(event: FormEvent) {
    event.preventDefault();
    if (!joinCode.trim()) return;
    await mutate(
      "/api/trips/join",
      { method: "POST", body: JSON.stringify({ code: joinCode }) },
      "You're on the trip.",
    );
    setJoinCode("");
  }

  async function onLogout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    onSignedOut();
  }

  async function onAddFriend(event: FormEvent) {
    event.preventDefault();
    if (!selected || !friendName.trim()) return;
    await mutate(
      `/api/trips/${selected.trip.id}/members`,
      { method: "POST", body: JSON.stringify({ name: friendName }) },
      `${friendName.trim()} is on the trip.`,
    );
  }

  const viewerId = selected?.trip.members.find((member) => member.userId === account.id)?.id;
  const viewerNet =
    selected && viewerId
      ? (selected.balances.find((balance) => balance.memberId === viewerId)?.netCents ?? 0)
      : null;
  const headline = balanceHeadline(viewerNet);
  const yourShare = selected?.suggestions.filter((item) => item.fromId === viewerId) ?? [];
  const waitingOnOthers = selected?.suggestions.filter((item) => item.fromId !== viewerId) ?? [];
  const suggestion = yourShare[0];
  const otherMember = selected?.trip.members.find((member) => member.id !== viewerId);
  const notices = selected?.trip.notices ?? [];
  const unreadCount = viewerId ? notices.filter((item) => !item.seenBy.includes(viewerId)).length : 0;

  useEffect(() => {
    if (!selected || !viewerId) return;
    const unread = (selected.trip.notices ?? []).filter((item) => !item.seenBy.includes(viewerId));
    if (unread.length === 0) return;
    const latest = unread[unread.length - 1];
    const key = `${selected.trip.id}:${viewerId}:${unread.map((item) => item.id).join(",")}`;
    if (seenRequest.current === key) return;
    seenRequest.current = key;
    setNotice(latest?.text ?? null);
    void api<LedgerSnapshot>(`/api/trips/${selected.trip.id}/notices/seen`, {
      method: "POST",
      body: JSON.stringify({ memberId: viewerId }),
    })
      .then((data) => {
        setTrips(data.trips);
      })
      .catch(() => {
        seenRequest.current = null;
      });
  }, [selected, viewerId]);

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <p className="brand-name">Trippin</p>
          <p className="brand-kicker">Trip costs, kept honest.</p>
        </div>
        <div className="account-bar">
          <span>{account.name}</span>
          <button className="btn-text" type="button" onClick={() => void onLogout()}>
            Log out
          </button>
        </div>
      </header>

      {loadError ? (
        <div className="stage">
          <p className="banner">{loadError}</p>
          <button className="btn btn-primary" type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className="banner">Opening the ledger…</p>
      ) : (
        <div className="workspace">
          <aside className="sidebar">
            <div className="sidebar-head">
              <p className="eyebrow">Trips</p>
              <button className="btn btn-ghost btn-small" type="button" onClick={() => setPanel("trip")}>
                New trip
              </button>
            </div>
            <form className="join-form" onSubmit={(event) => void onJoin(event)}>
              <label className="sr-only" htmlFor="join-code">
                Join code
              </label>
              <input
                id="join-code"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value)}
                placeholder="Join code"
                autoComplete="off"
              />
              <button className="btn btn-ghost btn-small" type="submit" disabled={busy}>
                Join
              </button>
            </form>
            <ul className="trip-list">
              {trips.map((view) => {
                const net = yourNet(view, account.id);
                return (
                  <li key={view.trip.id}>
                    <button
                      type="button"
                      className={view.trip.id === selected?.trip.id ? "trip-card is-active" : "trip-card"}
                      onClick={() => {
                        setSelectedId(view.trip.id);
                        setActionError(null);
                      }}
                      aria-current={view.trip.id === selected?.trip.id ? "true" : undefined}
                    >
                      <span className="trip-card-destination">{view.trip.destination}</span>
                      <span className="trip-card-meta">
                        {formatRange(view.trip.startDate, view.trip.endDate)}
                      </span>
                      <span className={`trip-card-balance ${net === null ? "" : balanceClass(net)}`}>
                        {net === null ? "No balance for you" : yourBalancePhrase(net)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {process.env.NODE_ENV === "production" ? null : (
              <div className="sidebar-foot">
                <button
                  className="btn-text"
                  type="button"
                  disabled={busy}
                  onClick={() => void mutate("/api/reset", { method: "POST" }, "Sample trips restored.")}
                >
                  Restore sample trips
                </button>
              </div>
            )}
          </aside>

          {selected ? (
            <main className="stage" aria-busy={busy}>
              {actionError && panel === null ? <p className="banner">{actionError}</p> : null}
              <header className="hero">
                <div className="hero-kicker">
                  <span>{formatRange(selected.trip.startDate, selected.trip.endDate)}</span>
                  <span className="status">
                    {tripStatus(selected.trip.startDate, selected.trip.endDate)}
                  </span>
                  <span className="ticket">TRP {selected.trip.id.slice(0, 8).toUpperCase()}</span>
                  {stripe?.checkout && stripe.webhook ? (
                    <span className="status">Stripe connected</span>
                  ) : null}
                </div>
                <h1 className="destination">{selected.trip.destination}</h1>
                <p className="hero-sub">{selected.trip.name}</p>
                <div className="member-row">
                  {selected.trip.members.map((member, index) => (
                    <span key={member.id} className="member-chip">
                      <span className="avatar" style={{ background: memberColor(index) }}>
                        {initials(member.name)}
                      </span>
                      {member.name}
                      {member.userId === account.id ? <span className="you-tag">you</span> : null}
                    </span>
                  ))}
                  <form className="friend-form" onSubmit={(event) => void onAddFriend(event)}>
                    <label className="sr-only" htmlFor="friend-name">
                      Add a friend
                    </label>
                    <input
                      id="friend-name"
                      value={friendName}
                      onChange={(event) => setFriendName(event.target.value)}
                      placeholder="Add a friend"
                    />
                    <button className="btn btn-ghost btn-small" type="submit" disabled={busy}>
                      Add
                    </button>
                  </form>
                </div>
                <p className="join-code">
                  Join code <strong>{selected.trip.joinCode}</strong>
                </p>
                <div className="hero-actions">
                  {/* <button className="btn btn-primary" type="button" onClick={() => setPanel("expense")}>
                    Add expense
                  </button> */}
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => setPanel("settle")}
                    disabled={selected.trip.members.length < 2}
                  >
                    Record a payment
                  </button>
                </div>
              </header>

              {selected.totalCents === 0 ? (
                <form className="bill-form" onSubmit={(event) => void onSetBill(event)}>
                  <label className="viewer-field">
                    Amount
                    <input
                      value={billAmount}
                      onChange={(event) => setBillAmount(event.target.value)}
                      inputMode="decimal"
                      placeholder="1200.00"
                    />
                  </label>
                  <label className="viewer-field">
                    Who covered it
                    <select
                      value={
                        selected.trip.members.some((member) => member.id === billPayer)
                          ? billPayer
                          : viewerId || selected.trip.members[0]?.id || ""
                      }
                      onChange={(event) => setBillPayer(event.target.value)}
                    >
                      {selected.trip.members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="btn btn-primary" type="submit" disabled={busy || selected.trip.members.length === 0}>
                    Set the bill
                  </button>
                </form>
              ) : null}

              <section className="stats" aria-label="Trip summary">
                <article className="stat">
                  <span className="stat-label">The bill</span>
                  <span className="stat-value">{formatMoney(selected.totalCents)}</span>
                </article>
                <article className="stat">
                  <span className="stat-label">{headline.label}</span>
                  <span className={`stat-value ${headline.tone}`}>{headline.value}</span>
                </article>
                <OpenBalance key={selected.trip.id} cents={selected.openCents} />
              </section>

              <section className="panel notice-panel" aria-labelledby="notices-heading">
                <div className="panel-head">
                  <h2 id="notices-heading">Notifications</h2>
                  <span className="muted">{unreadCount > 0 ? `${unreadCount} new` : "For everyone"}</span>
                </div>
                {notices.length === 0 ? (
                  <p className="empty">When someone pays their share, everyone on the trip gets a note.</p>
                ) : (
                  <ul className="notice-list">
                    {[...notices].reverse().map((item) => (
                      <NoticeRow key={item.id} notice={item} unread={viewerId ? !item.seenBy.includes(viewerId) : false} />
                    ))}
                  </ul>
                )}
              </section>

              <div className="columns">
                {/* Ongoing expenses
                <section className="panel" aria-labelledby="expenses-heading">
                  <div className="panel-head">
                    <h2 id="expenses-heading">Expenses</h2>
                  </div>
                  ...running tab of stays, meals, and tickets...
                </section>
                */}
                <section className="panel" aria-labelledby="paid-heading">
                  <div className="panel-head">
                    <h2 id="paid-heading">Who paid</h2>
                  </div>
                  {selected.trip.settlements.length === 0 ? (
                    <p className="empty">No one has paid yet. The bill is still {formatMoney(selected.totalCents)}.</p>
                  ) : (
                    <ul className="recorded-list">
                      {[...selected.trip.settlements].reverse().map((settlement) => (
                        <li key={settlement.id} className="recorded-item">
                          <div className="recorded-copy">
                            <p className="expense-title">
                              {nameOf(selected.trip, settlement.from)} paid {nameOf(selected.trip, settlement.to)}
                            </p>
                            <p className="expense-meta">
                              {settlement.stripeSessionId ? "Card · " : ""}
                              {formatDay(settlement.date)}
                            </p>
                          </div>
                          <p className="expense-amount">{formatMoney(settlement.amountCents)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="panel" aria-labelledby="ledger-heading">
                  <div className="panel-head">
                    <h2 id="ledger-heading">Ledger</h2>
                  </div>
                  <ul className="balance-list">
                    {selected.balances.map((balance) => (
                      <li key={balance.memberId} className="balance">
                        <p className="balance-name">
                          {balance.name}
                          {balance.memberId === viewerId ? <span className="you-tag"> you</span> : null}
                        </p>
                        <p className={`balance-amount ${balanceClass(balance.netCents)}`}>
                          {balance.netCents === 0
                            ? "Even"
                            : `${balance.netCents > 0 ? "Is owed" : "Owes"} ${formatMoney(Math.abs(balance.netCents))}`}
                        </p>
                      </li>
                    ))}
                  </ul>

                  <p className="eyebrow" style={{ marginTop: 22 }}>
                    Your share
                  </p>
                  {yourShare.length === 0 ? (
                    <p className="empty">
                      {selected.totalCents === 0
                        ? "This trip does not have a bill yet."
                        : viewerNet !== null && viewerNet > 0
                          ? "You're waiting on other people to pay their shares."
                          : "You don't owe anything right now."}
                    </p>
                  ) : (
                    <ul className="transfer-list">
                      {yourShare.map((item) => (
                        <SuggestionRow
                          key={`${item.fromId}-${item.toId}-${item.amountCents}`}
                          trip={selected.trip}
                          suggestion={item}
                          busy={busy}
                          canPay
                          onPay={() => void onPay(item.fromId, item.toId)}
                        />
                      ))}
                    </ul>
                  )}
                  {waitingOnOthers.length > 0 ? (
                    <>
                      <p className="eyebrow" style={{ marginTop: 22 }}>
                        Their shares
                      </p>
                      <ul className="transfer-list">
                        {waitingOnOthers.map((item) => (
                          <SuggestionRow
                            key={`${item.fromId}-${item.toId}-${item.amountCents}`}
                            trip={selected.trip}
                            suggestion={item}
                            busy={busy}
                            canPay={false}
                            onPay={() => undefined}
                          />
                        ))}
                      </ul>
                    </>
                  ) : null}

                  <p className="footnote">
                    {stripe?.checkout && stripe.webhook
                      ? "Stripe is connected. Pay charges this share on a card, and the open balance drops when Stripe confirms it. Record a payment is for cash and does not charge a card."
                      : stripe?.checkout
                        ? "Stripe can open Checkout, but the trip will not update until the webhook is connected."
                        : "Stripe is not connected yet. Pay cannot charge a card."}
                  </p>
                </section>
              </div>
            </main>
          ) : (
            <main className="stage">
              <h1 className="destination">No trips yet</h1>
              <p className="hero-sub">Start a trip, or join one with a code from a friend.</p>
              <div className="hero-actions">
                <button className="btn btn-primary" type="button" onClick={() => setPanel("trip")}>
                  New trip
                </button>
              </div>
            </main>
          )}
        </div>
      )}

      {/* {panel === "expense" && selected ? (
        <ExpenseSheet
          trip={selected.trip}
          busy={busy}
          error={actionError}
          onClose={() => setPanel(null)}
          onSubmit={(draft) => void onCreateExpense(draft)}
        />
      ) : null} */}
      {panel === "settle" && selected ? (
        <SettleSheet
          trip={selected.trip}
          initialFrom={suggestion?.fromId ?? viewerId ?? selected.trip.members[0]?.id ?? ""}
          initialTo={suggestion?.toId ?? otherMember?.id ?? ""}
          initialAmount={suggestion ? (suggestion.amountCents / 100).toFixed(2) : ""}
          busy={busy}
          error={actionError}
          onClose={() => setPanel(null)}
          onSubmit={(draft) => void onSettle(draft)}
        />
      ) : null}
      {panel === "trip" ? (
        <TripSheet
          busy={busy}
          error={actionError}
          onClose={() => setPanel(null)}
          onSubmit={(draft) => void onCreateTrip(draft)}
        />
      ) : null}
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function OpenBalance({ cents }: { cents: number }) {
  const [shown, setShown] = useState(cents);
  const [drop, setDrop] = useState<number | null>(null);

  if (cents !== shown) {
    setShown(cents);
    setDrop(cents < shown ? shown - cents : null);
  }

  useEffect(() => {
    if (drop === null) return;
    const timeout = window.setTimeout(() => setDrop(null), 2200);
    return () => window.clearTimeout(timeout);
  }, [drop]);

  return (
    <article className={drop ? "stat is-dropping" : "stat"}>
      <span className="stat-label">Still open</span>
      <span className="stat-value">{formatMoney(cents)}</span>
      {drop ? <span className="stat-drop">−{formatMoney(drop)}</span> : null}
    </article>
  );
}

function NoticeRow({ notice, unread }: { notice: TripNotice; unread: boolean }) {
  return (
    <li className={unread ? "notice-item is-new" : "notice-item"}>
      <p className="expense-title">{notice.text}</p>
      <p className="expense-meta">{formatDay(notice.date)}</p>
    </li>
  );
}

function SuggestionRow({
  trip,
  suggestion,
  busy,
  canPay,
  onPay,
}: {
  trip: Trip;
  suggestion: Suggestion;
  busy: boolean;
  canPay: boolean;
  onPay: () => void;
}) {
  return (
    <li className="transfer">
      <div className="transfer-copy">
        <p className="transfer-people">
          <span>{nameOf(trip, suggestion.fromId)}</span>
          <span className="arrow" aria-hidden="true">
            →
          </span>
          <span>{nameOf(trip, suggestion.toId)}</span>
        </p>
        <p className="expense-meta">{formatMoney(suggestion.amountCents)}</p>
      </div>
      {canPay ? (
        <button className="btn btn-small btn-primary" type="button" disabled={busy} onClick={onPay}>
          Pay {formatMoney(suggestion.amountCents)}
        </button>
      ) : (
        <span className="muted">Pays separately</span>
      )}
    </li>
  );
}
