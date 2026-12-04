import { useEffect, useState } from "react";
import { BackspaceIcon, ChevronLeft } from "../components/Icons";
import { TicketGrid } from "../components/TicketGrid";
import { type Account, addEntry, type Category, loadToday, recentPlaces } from "../lib/db";
import { inboxView } from "../lib/inbox";
import { formatINR, keypad, toPaise } from "../lib/money";
import { isLent } from "../lib/tickets";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];
const grouping = new Intl.NumberFormat("en-IN");
const LAST_ACCOUNT = "my-finance-tracker:last-account";

// Shows the typed string with Indian grouping while keeping exactly what was typed after the dot.
function typed(s: string) {
  if (!s) return "0";
  const [int, dec] = s.split(".");
  return grouping.format(Number(int)) + (dec !== undefined ? `.${dec}` : "");
}

// The main action. You type every rupee yourself: amount, where it went, how you paid, then a category ticket saves it.
export function AddEntry({ categories, accounts, direction: startDirection, notify, onClose }: {
  categories: Category[];
  accounts: Account[];
  direction: "debit" | "credit";
  notify: (m: string) => void;
  onClose: (saved: boolean) => void;
}) {
  const [direction, setDirection] = useState(startDirection);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"amount" | "details">("amount");
  const [payee, setPayee] = useState("");
  const [note, setNote] = useState("");
  const [accountId, setAccountId] = useState<number>(() => Number(localStorage.getItem(LAST_ACCOUNT)) || accounts[0]?.id);
  const [split, setSplit] = useState(false);
  const [places, setPlaces] = useState<Awaited<ReturnType<typeof recentPlaces>>>([]);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paise = toPaise(amount);
  const spend = direction === "debit";

  useEffect(() => {
    recentPlaces(direction).then(setPlaces).catch(() => setPlaces([]));
  }, [direction]);

  const q = payee.trim().toLowerCase();
  const matches = places.filter((p) => p.payee.toLowerCase() !== q && (!q || p.payee.toLowerCase().includes(q))).slice(0, 6);

  function pickPlace(p: (typeof places)[number]) {
    setPayee(p.payee);
    setAccountId(p.account_id);
    setSuggested(p.category_id);
  }

  async function save(categoryId: number) {
    if (!paise || saving !== null) return;
    setSaving(categoryId);
    setError(null);
    const cat = categories.find((c) => c.id === categoryId);
    try {
      await addEntry({
        direction,
        amount_paise: paise,
        category_id: categoryId,
        account_id: accountId,
        payee: payee.trim() || null,
        note: note.trim() || null,
        split: spend && (split || isLent(cat)),
      });
      localStorage.setItem(LAST_ACCOUNT, String(accountId));
      // The moment of noticing: what this cost, and what today adds up to now.
      const today = inboxView(await loadToday());
      const where = payee.trim() ? ` at ${payee.trim()}` : ` on ${cat?.name}`;
      notify(spend
        ? `${formatINR(paise)}${where}. Today: ${formatINR(today.spentToday)} spent`
        : `+${formatINR(paise)} from ${payee.trim() || cat?.name} saved`);
      onClose(true);
    } catch {
      setError("Couldn't save on this phone. Free up some storage and tap the category again.");
      setSaving(null);
    }
  }

  const back = (label: React.ReactNode, onClick: () => void) => (
    <button type="button" onClick={onClick} className="mx-2 mt-2 flex min-h-11 items-center gap-1 self-start px-2 text-muted">
      <ChevronLeft />
      {label}
    </button>
  );

  const field = "h-12 w-full rounded-xl border border-seam bg-rack px-4 text-[16px] placeholder:text-dim";
  const shown = categories.filter((c) => c.kind === (spend ? "spend" : "income"));

  return (
    <section className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-satchel pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      {step === "details" ? (
        <>
          {back(<span className={`font-num text-[24px] font-bold ${spend ? "text-out" : "text-in"}`}>{spend ? "−" : "+"}{formatINR(paise!)}</span>, () => setStep("amount"))}
          <label className="mx-4 mt-2 flex flex-col gap-1 text-[13px] font-semibold text-muted">
            {spend ? "Where did it go?" : "Who from?"}
            <input
              value={payee}
              maxLength={60}
              onChange={(e) => {
                setPayee(e.target.value);
                setSuggested(null);
              }}
              placeholder={spend ? "e.g. Canteen, Zomato, auto" : "e.g. Mom, Rahul"}
              enterKeyHint="done"
              className={field}
            />
          </label>
          {matches.length > 0 && (
            <div className="mx-4 mt-2 flex flex-wrap gap-2" aria-label="Places you've used before">
              {matches.map((p) => (
                <button key={p.payee} type="button" onClick={() => pickPlace(p)} className="min-h-9 rounded-full border border-seam px-3 text-[14px] font-semibold text-muted active:bg-rack">
                  {p.payee}
                </button>
              ))}
            </div>
          )}

          <div className="mx-4 mt-4">
            <p className="text-[13px] font-semibold text-muted">{spend ? "Paid with" : "Into"}</p>
            <div role="radiogroup" className="mt-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${accounts.length}, minmax(0, 1fr))` }}>
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={accountId === a.id}
                  onClick={() => setAccountId(a.id)}
                  className="h-11 rounded-xl border border-seam text-[15px] font-semibold text-muted aria-checked:border-paper aria-checked:bg-paper aria-checked:text-ink"
                >
                  {a.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mx-4 mt-3">
            <input value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" className={field} />
          </div>
          {spend && (
            <label className="mx-4 mt-1 flex min-h-11 items-center gap-3 text-[15px]">
              <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} className="size-5 accent-[var(--color-paper)]" />
              Split with others
            </label>
          )}
          {error && <p role="alert" className="mx-4 mt-2 text-[14px] text-alert">{error}</p>}
          <div className="mt-auto px-4 pb-4 pt-4">
            <p className="mb-3 text-[15px] text-muted">Tap a category to save.{suggested ? ` Last time: ${categories.find((c) => c.id === suggested)?.name}.` : ""}</p>
            <TicketGrid categories={shown} onPick={save} activeId={saving} disabled={saving !== null} />
          </div>
        </>
      ) : (
        <>
          <div className="mx-2 mt-2 flex items-center justify-between">
            {back(<span className="text-[17px] font-semibold text-paper">Close</span>, () => onClose(false))}
            <div role="radiogroup" aria-label="Money out or in" className="mr-2 mt-2 flex rounded-full border border-seam p-1">
              {(["debit", "credit"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={direction === d}
                  onClick={() => setDirection(d)}
                  className="min-h-9 rounded-full px-4 text-[15px] font-semibold text-muted aria-checked:bg-paper aria-checked:text-ink"
                >
                  {d === "debit" ? "Spent" : "Got"}
                </button>
              ))}
            </div>
          </div>
          <div className="perforated mx-4 mt-auto rounded-b-2xl bg-paper px-5 pb-4 pt-6 text-ink">
            <p className="text-[14px] text-ink-soft">{spend ? "How much did you spend?" : "How much came in?"}</p>
            <p className="mt-2 text-right font-num font-extrabold leading-none tracking-[-0.02em]" aria-live="polite">
              <span className={`text-[64px] ${!amount ? "text-ink-soft" : spend ? "text-out-ink" : "text-in-ink"}`}>{spend ? "−" : "+"}₹{typed(amount)}</span>
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 px-4 pt-4">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAmount((s) => keypad(s, k))}
                aria-label={k === "del" ? "Delete" : k === "." ? "Decimal point" : k}
                className="flex h-16 items-center justify-center rounded-xl bg-rack font-num text-[30px] font-semibold active:bg-seam"
              >
                {k === "del" ? <BackspaceIcon /> : k}
              </button>
            ))}
          </div>
          <div className="px-4 pb-4 pt-3">
            <button
              type="button"
              disabled={!paise}
              onClick={() => setStep("details")}
              className="h-14 w-full rounded-xl bg-paper text-[17px] font-bold text-ink disabled:bg-rack disabled:text-dim"
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
