// Everything lives on this device, in localStorage. No account, no server.
// Backup/Restore (exportData / importData) is how data moves to a new phone or survives a cleared browser.

export type Row = Record<string, unknown> & { id: number };
export type Tables = {
  categories: Row[];
  accounts: Row[];
  transactions: Row[];
  owed: Row[];
  month_budgets: Row[];
  budgets: Row[];
  subscriptions: Row[];
};

const KEY = "my-finance-tracker:v1";

const SPEND = ["Food:🍔", "Groceries:🛒", "Transport:🚌", "Shopping:🛍️", "Subscriptions:🔁", "Bills:🧾", "Entertainment:🎬", "Education:📚", "Health:💊", "Travel:✈️", "Gifts:🎁", "Other:📦", "Lent:💸"];
const INCOME = ["Allowance:💰", "Repayment:🤝", "Refund:↩️", "Other income:💵"];

function seed(): Tables {
  return {
    categories: [...SPEND.map((s) => [s, "spend"]), ...INCOME.map((s) => [s, "income"])].map(([s, kind], i) => ({
      id: i + 1, name: s.split(":")[0], emoji: s.split(":")[1], sort: i + 1, kind,
    })),
    accounts: [
      { id: 1, name: "UPI", type: "savings", last4: null },
      { id: 2, name: "Card", type: "credit_card", last4: null },
      { id: 3, name: "Cash", type: "cash", last4: null },
    ],
    transactions: [],
    owed: [],
    month_budgets: [],
    budgets: [],
    subscriptions: [],
  };
}

let cache: Tables | null = null;

export function db(): Tables {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...seed(), ...(JSON.parse(raw) as Partial<Tables>) } as Tables : seed();
  } catch {
    cache = seed();
  }
  return cache;
}

// Writes are synchronous; a failure (storage full or blocked) throws so the screen shows its "Couldn't save".
export function commit() {
  localStorage.setItem(KEY, JSON.stringify(db()));
}

export const nextId = (rows: Row[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

// Deep copies so screens never mutate stored rows by accident.
export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function exportData(): string {
  return JSON.stringify({ app: "my-finance-tracker", version: 1, exported_at: new Date().toISOString(), data: db() }, null, 1);
}

// Replaces everything on this device with a backup file's contents.
export function importData(text: string) {
  const parsed = JSON.parse(text) as { app?: string; data?: Partial<Tables> };
  if (parsed.app !== "my-finance-tracker" || !parsed.data || !Array.isArray(parsed.data.transactions)) {
    throw new Error("Not a backup from this app");
  }
  cache = { ...seed(), ...parsed.data } as Tables;
  commit();
}

// Ask the browser not to clear our storage when space runs low (best effort).
export function persistStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
