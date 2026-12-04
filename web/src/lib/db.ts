// Data layer. Same shape the screens always used, now backed by this device's storage (store.ts).
// Rules the old Postgres database enforced (my share, splits, part paybacks) are kept here.
import type { Sub } from "./budget";
import { istDayKey, monthRange } from "./dates";
import type { Owed } from "./owed";
import { clone, commit, db, nextId, type Row } from "./store";

export type Category = { id: number; name: string; emoji: string | null; sort: number; kind: "spend" | "income" };
export type Account = { id: number; name: string; type: "savings" | "credit_card" | "cash"; last4: string | null };
export type Txn = {
  id: number;
  account_id: number;
  direction: "debit" | "credit";
  amount_paise: number;
  my_share_paise: number;
  occurred_at: string;
  payee: string | null;
  vpa_masked: string | null;
  category_id: number | null;
  note: string | null;
  status: "pending" | "confirmed";
  source: "email" | "manual";
  is_transfer: boolean;
  is_split: boolean;
  subscription_id: number | null;
};
export type TxnPatch = Partial<Omit<Txn, "id" | "source" | "subscription_id">>;

const txns = () => db().transactions as unknown as Txn[];
const owed = () => db().owed as unknown as Owed[];
const out = <T,>(v: T) => Promise.resolve(clone(v));

const istStart = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
const byNewest = (a: Txn, b: Txn) => b.occurred_at.localeCompare(a.occurred_at);

// Runs a change and saves it; if the rules reject it, nothing is saved (the stored copy is reloaded).
function write(change: () => void): Promise<void> {
  const before = JSON.stringify(db());
  try {
    change();
    commit();
    return Promise.resolve();
  } catch (e) {
    Object.assign(db(), JSON.parse(before));
    return Promise.reject(e);
  }
}

// my share = amount − what others owe on it (paid back or not). Never below 0 or above the amount.
function recomputeShare(txnId: number) {
  const t = txns().find((x) => x.id === txnId);
  if (!t) return;
  const others = owed().filter((o) => o.transaction_id === txnId).reduce((s, o) => s + o.amount_paise, 0);
  const share = t.amount_paise - others;
  if (share < 0 || share > t.amount_paise) throw new Error("More is owed than the payment");
  t.my_share_paise = share;
}

export async function loadRefs() {
  const d = db();
  return {
    categories: clone(d.categories as unknown as Category[]).sort((a, b) => a.sort - b.sort),
    accounts: clone(d.accounts as unknown as Account[]).sort((a, b) => a.id - b.id),
  };
}

// Today's entries (IST midnight to midnight).
export function loadToday(now = new Date()): Promise<Txn[]> {
  const today = istStart(istDayKey(now.toISOString()));
  return out(txns().filter((t) => t.occurred_at >= today));
}

export type NewEntry = {
  direction: "debit" | "credit";
  amount_paise: number;
  category_id: number;
  account_id: number;
  payee: string | null;
  note: string | null;
  split: boolean;
  occurred_at?: string;
};

export function addEntry(e: NewEntry) {
  return write(() => {
    const id = nextId(db().transactions);
    db().transactions.push({
      id,
      account_id: e.account_id,
      direction: e.direction,
      amount_paise: e.amount_paise,
      my_share_paise: e.amount_paise,
      occurred_at: e.occurred_at ?? new Date().toISOString(),
      payee: e.payee,
      vpa_masked: null,
      category_id: e.category_id,
      note: e.note,
      status: "confirmed",
      source: "manual",
      is_transfer: false,
      is_split: e.direction === "debit" && e.split,
      subscription_id: null,
    });
  });
}

// Places you've typed before, most used first, for one-tap suggestions.
export async function recentPlaces(direction: "debit" | "credit"): Promise<{ payee: string; category_id: number | null; account_id: number }[]> {
  const seen = new Map<string, { payee: string; category_id: number | null; account_id: number; n: number; last: string }>();
  for (const t of txns()) {
    if (t.direction !== direction || !t.payee) continue;
    const k = t.payee.trim().toLowerCase();
    const s = seen.get(k);
    if (!s) seen.set(k, { payee: t.payee.trim(), category_id: t.category_id, account_id: t.account_id, n: 1, last: t.occurred_at });
    else {
      s.n++;
      if (t.occurred_at > s.last) Object.assign(s, { category_id: t.category_id, account_id: t.account_id, last: t.occurred_at });
    }
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).map(({ payee, category_id, account_id }) => ({ payee, category_id, account_id }));
}

// Search spans all months; otherwise the list is one IST month.
export function loadTxns(f: { month: string; categoryId: number | null; accountId: number | null; q: string }): Promise<Txn[]> {
  const q = f.q.trim().toLowerCase();
  const [from, to] = monthRange(f.month);
  return out(
    txns()
      .filter((t) => (q ? `${t.payee ?? ""} ${t.note ?? ""}`.toLowerCase().includes(q) : t.occurred_at >= from && t.occurred_at < to))
      .filter((t) => !f.categoryId || t.category_id === f.categoryId)
      .filter((t) => !f.accountId || t.account_id === f.accountId)
      .sort(byNewest)
      .slice(0, 1000),
  );
}

export function updateTxn(id: number, patch: TxnPatch) {
  return write(() => {
    const t = txns().find((x) => x.id === id);
    if (!t) throw new Error("Not found");
    const { my_share_paise: _ignored, ...rest } = patch;
    Object.assign(t, rest);
    recomputeShare(id);
  });
}

// Deleting a payment also deletes the debts named on it.
export function deleteTxn(id: number) {
  return write(() => {
    const d = db();
    d.transactions = d.transactions.filter((t) => t.id !== id);
    d.owed = d.owed.filter((o) => o.transaction_id !== id);
  });
}

// All debts plus every payment marked split (some may still need names).
export function loadOwedData(): Promise<{ owed: Owed[]; splits: Txn[] }> {
  return out({
    owed: [...owed()].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    splits: txns().filter((t) => t.is_split).sort(byNewest),
  });
}

// Replaces the open debts on one payment. Over-assigning fails and nothing changes.
// An empty list = "not split after all" (clears the flag unless something was already paid back).
export function setSplit(txnId: number, people: { person: string; amount_paise: number }[]) {
  return write(() => {
    const d = db();
    const t = txns().find((x) => x.id === txnId);
    if (!t) throw new Error("Not found");
    d.owed = d.owed.filter((o) => !(o.transaction_id === txnId && !o.settled_at));
    for (const p of people) {
      if (!p.person.trim() || p.amount_paise <= 0) throw new Error("Bad debt");
      d.owed.push({
        id: nextId(d.owed), transaction_id: txnId, person: p.person.trim(), amount_paise: p.amount_paise,
        note: null, lent_on: null, settled_txn_id: null, settled_at: null, created_at: new Date().toISOString(),
      });
    }
    if (people.length) t.is_split = true;
    else if (!owed().some((o) => o.transaction_id === txnId)) t.is_split = false;
    recomputeShare(txnId);
  });
}

// A debt added by hand: no payment, so nothing counts toward Spent.
export type DebtPatch = { person: string; amount_paise: number; note: string | null; lent_on: string };

export function addDebt(debt: DebtPatch) {
  return write(() => {
    const d = db();
    d.owed.push({ id: nextId(d.owed), transaction_id: null, settled_txn_id: null, settled_at: null, created_at: new Date().toISOString(), ...debt });
  });
}

export function updateDebt(id: number, patch: DebtPatch) {
  return write(() => {
    const o = owed().find((x) => x.id === id);
    if (!o) throw new Error("Not found");
    Object.assign(o, patch);
    if (o.transaction_id) recomputeShare(o.transaction_id);
  });
}

export function deleteDebt(id: number) {
  return write(() => {
    const d = db();
    const o = owed().find((x) => x.id === id);
    d.owed = d.owed.filter((x) => x.id !== id);
    if (o?.transaction_id) recomputeShare(o.transaction_id);
  });
}

// Marked paid back by hand.
export function settleOwed(ids: number[]) {
  return write(() => {
    const at = new Date().toISOString();
    for (const o of owed()) if (ids.includes(o.id) && !o.settled_at) o.settled_at = at;
  });
}

// Part or all of one debt. A part payback shrinks the open row and adds a settled row for the paid part,
// on the same payment and lending date, so my share never changes.
export function settleDebt(id: number, amountPaise: number) {
  return write(() => {
    const d = db();
    const o = owed().find((x) => x.id === id);
    if (!o || o.settled_at || amountPaise <= 0 || amountPaise > o.amount_paise) throw new Error("Can't settle");
    const at = new Date().toISOString();
    if (amountPaise === o.amount_paise) {
      o.settled_at = at;
      return;
    }
    o.amount_paise -= amountPaise;
    d.owed.push({ ...o, id: nextId(d.owed), amount_paise: amountPaise, settled_at: at, settled_txn_id: null } as unknown as Row);
  });
}

export type Budget = { total: number | null; limits: Map<number, number>; txns: Txn[]; subs: Sub[] };

// The plan in force for a month = the latest monthly total on or before it, with that same month's category limits.
export async function loadBudget(ym: string): Promise<Budget> {
  const d = db();
  const [from, to] = monthRange(ym);
  const row = (d.month_budgets as unknown as { month: string; total_paise: number }[])
    .filter((p) => p.month <= `${ym}-01`)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const limits = row ? (d.budgets as unknown as { category_id: number; month: string; limit_paise: number }[]).filter((b) => b.month === row.month) : [];
  return {
    total: row?.total_paise ?? null,
    limits: new Map(limits.map((l) => [l.category_id, l.limit_paise])),
    txns: clone(txns().filter((t) => t.direction === "debit" && t.occurred_at >= from && t.occurred_at < to)),
    subs: clone(d.subscriptions as unknown as Sub[]).sort((a, b) => a.merchant.localeCompare(b.merchant)),
  };
}

export type SubPatch = Pick<Sub, "merchant" | "amount_paise" | "cycle" | "next_due" | "account_id" | "active">;

export function saveSub(id: number | null, patch: SubPatch) {
  return write(() => {
    const d = db();
    if (id === null) d.subscriptions.push({ id: nextId(d.subscriptions), last_charged: null, mandate_id: null, ...patch });
    else {
      const s = d.subscriptions.find((x) => x.id === id);
      if (!s) throw new Error("Not found");
      Object.assign(s, patch);
    }
  });
}

// Deleting a subscription just unlinks any payment that pointed at it.
export function deleteSub(id: number) {
  return write(() => {
    const d = db();
    d.subscriptions = d.subscriptions.filter((x) => x.id !== id);
    for (const t of txns()) if (t.subscription_id === id) t.subscription_id = null;
  });
}

export function saveBudget(ym: string, total: number, limits: Map<number, number>) {
  return write(() => {
    const d = db();
    const month = `${ym}-01`;
    d.month_budgets = d.month_budgets.filter((m) => m.month !== month);
    d.month_budgets.push({ id: nextId(d.month_budgets), month, total_paise: total });
    d.budgets = d.budgets.filter((b) => b.month !== month);
    for (const [category_id, limit_paise] of limits) d.budgets.push({ id: nextId(d.budgets), category_id, month, limit_paise });
  });
}
