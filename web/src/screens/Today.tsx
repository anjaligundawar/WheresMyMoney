import { useCallback, useEffect, useState } from "react";
import { BudgetLine } from "../components/BudgetLine";
import { EditSheet } from "../components/EditSheet";
import { PlusIcon } from "../components/Icons";
import { TodayCard, YesterdayRecap } from "../components/TodayCard";
import { TxnRow } from "../components/TxnRow";
import { dayAllowance, dayRecap } from "../lib/budget";
import { currentMonth, istDayKey } from "../lib/dates";
import { type Account, type Budget, type Category, loadBudget, loadToday, type Txn } from "../lib/db";
import { inboxView, TRACK_FROM } from "../lib/inbox";
import { signedINR } from "../lib/money";

// Home screen: what today cost so far, today's budget, today's entries, and one big button to add the next one.
export function Today({ categories, accounts, onAdd, onOpenBudget }: {
  categories: Category[];
  accounts: Account[];
  onAdd: (direction: "debit" | "credit") => void;
  onOpenBudget: () => void;
}) {
  const [txns, setTxns] = useState<Txn[] | null>(null);
  const [editing, setEditing] = useState<Txn | null>(null);
  // This month's plan; on the 1st also last month's, for yesterday's recap.
  const [plan, setPlan] = useState<{ month: Budget; prev: Budget | null } | null>(null);

  const reload = useCallback(() => {
    loadToday().then(setTxns);
    const month = currentMonth();
    const prevMonth = istDayKey(new Date(Date.now() - 86_400_000).toISOString()).slice(0, 7);
    Promise.all([loadBudget(month), prevMonth !== month && prevMonth >= TRACK_FROM.slice(0, 7) ? loadBudget(prevMonth) : null])
      .then(([m, prev]) => setPlan({ month: m, prev }));
  }, []);
  useEffect(reload, [reload]);

  const view = txns ? inboxView(txns) : null;
  const yesterday = view ? istDayKey(new Date(Date.parse(`${view.today}T00:00:00+05:30`) - 86_400_000).toISOString()) : "";
  const yPlan = plan && (yesterday.slice(0, 7) === view?.today.slice(0, 7) ? plan.month : plan.prev);
  const cat = (id: number | null) => categories.find((c) => c.id === id);
  const acct = (id: number) => accounts.find((a) => a.id === id);

  return (
    <section className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-4 pt-3">
        <h1 className="text-[28px] font-bold leading-tight">Today</h1>
        <button type="button" onClick={() => onAdd("credit")} className="flex min-h-11 items-center gap-1 rounded-full border border-seam pl-2 pr-3 text-[15px] font-semibold">
          <PlusIcon />
          Money in
        </button>
      </header>

      {view && (
        <>
          <div className="mt-3 flex gap-8 px-4">
            <p>
              <span className="block text-[13px] text-dim">Spent today</span>
              <span className="font-num text-[30px] font-extrabold leading-tight text-out">{signedINR(view.spentToday, "out")}</span>
            </p>
            {view.receivedToday > 0 && (
              <p>
                <span className="block text-[13px] text-dim">Received today</span>
                <span className="font-num text-[30px] font-extrabold leading-tight text-in">{signedINR(view.receivedToday, "in")}</span>
              </p>
            )}
          </div>
          {plan && <TodayCard a={dayAllowance({ day: view.today, txns: plan.month.txns, total: plan.month.total })} onSetBudget={onOpenBudget} />}
          <BudgetLine plan={plan?.month ?? null} categories={categories} />

          <section aria-label="Today's entries" className="mt-4">
            <h2 className="border-b border-seam px-4 py-2 text-[13px] font-semibold text-muted">
              {view.todays.length === 0 ? "Nothing added yet today" : view.todays.length === 1 ? "1 entry today" : `${view.todays.length} entries today`}
            </h2>
            {view.todays.length === 0 ? (
              <>
                {yPlan && <YesterdayRecap r={dayRecap({ day: yesterday, txns: yPlan.txns, total: yPlan.total })} categories={categories} />}
                <p className="px-4 pt-4 text-[14px] text-dim">Spent something? Add it the moment you pay, while you still remember where it went.</p>
              </>
            ) : (
              <ul>
                {view.todays.map((t) => (
                  <li key={t.id}>
                    <TxnRow t={t} category={cat(t.category_id)} account={acct(t.account_id)} onClick={() => setEditing(t)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] mt-auto bg-satchel px-4 pb-3 pt-3">
            <button type="button" onClick={() => onAdd("debit")} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-paper text-[17px] font-bold text-ink">
              <PlusIcon />
              Add what you spent
            </button>
          </div>
        </>
      )}

      {editing && (
        <EditSheet
          txn={editing}
          categories={categories}
          accounts={accounts}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
