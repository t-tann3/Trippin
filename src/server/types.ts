export const CATEGORY_IDS = ["stay", "food", "transit", "activity", "other"] as const;

export type Category = (typeof CATEGORY_IDS)[number];

export type Member = {
  id: string;
  name: string;
  isYou?: boolean;
  userId?: string;
};

export type Account = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
};

export type PublicAccount = {
  id: string;
  name: string;
  email: string;
};

export type Expense = {
  id: string;
  title: string;
  amountCents: number;
  paidBy: string;
  splitAmong: string[];
  category: Category;
  date: string;
  note?: string;
};

export type Settlement = {
  id: string;
  from: string;
  to: string;
  amountCents: number;
  date: string;
  note?: string;
  stripeSessionId?: string;
};

export type CardCheckout = {
  sessionId: string;
  from: string;
  to: string;
  amountCents: number;
  status: "open" | "paid" | "failed";
};

export type TripNotice = {
  id: string;
  settlementId: string;
  actorId: string;
  text: string;
  amountCents: number;
  openCents: number;
  date: string;
  seenBy: string[];
};

export type Trip = {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  joinCode: string;
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
  notices: TripNotice[];
  checkouts: CardCheckout[];
};

export type Balance = {
  memberId: string;
  name: string;
  netCents: number;
};

export type Suggestion = {
  fromId: string;
  toId: string;
  amountCents: number;
};

export type TripView = {
  trip: Trip;
  totalCents: number;
  openCents: number;
  balances: Balance[];
  suggestions: Suggestion[];
};

export type LedgerSnapshot = {
  trips: TripView[];
  focusId?: string;
};
