import { useCallback, useEffect, useState } from "react";
import { GaugeIcon, InboxIcon, ListIcon, PeopleIcon } from "./components/Icons";
import { type Account, type Category, loadRefs } from "./lib/db";
import { persistStorage } from "./lib/store";
import { AddEntry } from "./screens/AddEntry";
import { Budget } from "./screens/Budget";
import { Owed } from "./screens/Owed";
import { Today } from "./screens/Today";
import { Transactions } from "./screens/Transactions";

type Tab = "today" | "budget" | "owed" | "list";

// No sign-in: everything is stored on this phone.
export default function App() {
  const [refs, setRefs] = useState<{ categories: Category[]; accounts: Account[] } | null>(null);
  const [tab, setTab] = useState<Tab>(() => (location.hash === "#list" ? "list" : location.hash === "#owed" ? "owed" : location.hash === "#budget" ? "budget" : "today"));
  const [adding, setAdding] = useState<"debit" | "credit" | null>(location.hash === "#add" ? "debit" : null);
  const [todayKey, setTodayKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    loadRefs().then(setRefs);
    persistStorage();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const notify = useCallback((m: string) => setToast(m), []);

  if (!refs) return null;

  const { categories, accounts } = refs;
  return (
    <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <main className="flex flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))]">
        {tab === "today" && <Today key={todayKey} categories={categories} accounts={accounts} onAdd={setAdding} onOpenBudget={() => setTab("budget")} />}
        {tab === "budget" && <Budget categories={categories} accounts={accounts} />}
        {tab === "owed" && <Owed categories={categories} accounts={accounts} notify={notify} />}
        {tab === "list" && <Transactions categories={categories} accounts={accounts} notify={notify} />}
      </main>

      {adding && (
        <AddEntry
          categories={categories}
          accounts={accounts}
          direction={adding}
          notify={notify}
          onClose={(saved) => {
            setAdding(null);
            if (saved) {
              setTab("today");
              setTodayKey((k) => k + 1);
            }
          }}
        />
      )}

      {toast && (
        <p role="status" className="fixed inset-x-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 rounded-xl bg-paper px-4 py-3 text-[15px] font-semibold text-ink">
          {toast}
        </p>
      )}

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-seam bg-satchel pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4">
          <TabButton label="Today" active={tab === "today"} onClick={() => setTab("today")}>
            <InboxIcon />
          </TabButton>
          <TabButton label="Budget" active={tab === "budget"} onClick={() => setTab("budget")}>
            <GaugeIcon />
          </TabButton>
          <TabButton label="Who owes me" active={tab === "owed"} onClick={() => setTab("owed")}>
            <PeopleIcon />
          </TabButton>
          <TabButton label="Transactions" active={tab === "list"} onClick={() => setTab("list")}>
            <ListIcon />
          </TabButton>
        </div>
      </nav>
    </div>
  );
}

function TabButton({ label, active, onClick, children }: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className="flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-semibold text-dim aria-[current=page]:text-paper"
    >
      {children}
      {label}
    </button>
  );
}
