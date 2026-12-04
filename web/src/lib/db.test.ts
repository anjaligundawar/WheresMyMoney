import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory localStorage so the on-device store runs under vitest.
const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
});

async function fresh() {
  mem.clear();
  vi.resetModules();
  return { db: await import("./db"), store: await import("./store") };
}

describe("on-device data", () => {
  let m: Awaited<ReturnType<typeof fresh>>;
  beforeEach(async () => {
    m = await fresh();
  });

  it("seeds categories and UPI / Card / Cash", async () => {
    const r = await m.db.loadRefs();
    expect(r.accounts.map((a) => a.name)).toEqual(["UPI", "Card", "Cash"]);
    expect(r.categories.find((c) => c.name === "Lent")?.kind).toBe("spend");
  });

  it("adds an entry, shows it today and in recent places, and survives a reload", async () => {
    await m.db.addEntry({ direction: "debit", amount_paise: 12000, category_id: 1, account_id: 1, payee: "Canteen", note: null, split: false });
    expect((await m.db.loadToday()).map((t) => [t.payee, t.my_share_paise, t.status])).toEqual([["Canteen", 12000, "confirmed"]]);
    expect((await m.db.recentPlaces("debit"))[0]).toMatchObject({ payee: "Canteen", category_id: 1, account_id: 1 });
    vi.resetModules();
    const again = await import("./db");
    expect(await again.loadToday()).toHaveLength(1);
  });

  it("split keeps my share = amount − owed, rejects over-assigning, and clears on empty", async () => {
    await m.db.addEntry({ direction: "debit", amount_paise: 90000, category_id: 1, account_id: 1, payee: "Pizza", note: null, split: true });
    await m.db.setSplit(1, [{ person: "Rahul", amount_paise: 30000 }, { person: "Priya", amount_paise: 30000 }]);
    expect((await m.db.loadToday())[0].my_share_paise).toBe(30000);
    await expect(m.db.setSplit(1, [{ person: "Rahul", amount_paise: 100000 }])).rejects.toThrow();
    expect((await m.db.loadToday())[0].my_share_paise).toBe(30000); // nothing changed
    await m.db.setSplit(1, []);
    const t = (await m.db.loadToday())[0];
    expect([t.my_share_paise, t.is_split]).toEqual([90000, false]);
  });

  it("a part payback splits the debt without changing my share", async () => {
    await m.db.addEntry({ direction: "debit", amount_paise: 60000, category_id: 1, account_id: 1, payee: null, note: null, split: true });
    await m.db.setSplit(1, [{ person: "Rahul", amount_paise: 40000 }]);
    await m.db.settleDebt(1, 15000);
    const { owed } = await m.db.loadOwedData();
    expect(owed.map((o) => [o.amount_paise, !!o.settled_at])).toEqual([[25000, false], [15000, true]]);
    expect((await m.db.loadToday())[0].my_share_paise).toBe(20000);
    await expect(m.db.settleDebt(1, 999999)).rejects.toThrow();
  });

  it("backup and restore round-trip, and restore rejects other files", async () => {
    await m.db.addEntry({ direction: "credit", amount_paise: 500000, category_id: 14, account_id: 1, payee: "Mom", note: null, split: false });
    const file = m.store.exportData();
    m = await fresh();
    expect(await m.db.loadToday()).toHaveLength(0);
    m.store.importData(file);
    expect((await m.db.loadToday())[0].payee).toBe("Mom");
    expect(() => m.store.importData("{}")).toThrow();
  });
});
