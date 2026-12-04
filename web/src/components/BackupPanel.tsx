import { useRef, useState } from "react";
import { exportData, importData } from "../lib/store";

// Data lives only on this phone, so a backup file is the safety net (new phone, cleared Safari data).
export function BackupPanel({ notify, onRestored }: { notify: (m: string) => void; onRestored: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [armed, setArmed] = useState(false);

  async function backup() {
    const name = `finance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([exportData()], name, { type: "application/json" });
    // On iPhone the share sheet lets you save it to Files, Drive or send it to yourself.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restore(f: File) {
    try {
      importData(await f.text());
      notify("Backup restored");
      setTimeout(() => location.reload(), 600);
      onRestored();
    } catch {
      notify("That file isn't a backup from this app.");
    }
    setArmed(false);
  }

  return (
    <section aria-label="Backup" className="mx-4 mb-4 mt-10 rounded-xl border border-seam px-4 py-3">
      <p className="text-[14px] text-dim">Your entries are saved only on this phone. Make a backup now and then so you never lose them.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={backup} className="min-h-11 flex-1 rounded-full border border-seam px-4 text-[15px] font-semibold">
          Back up
        </button>
        <button
          type="button"
          onClick={() => (armed ? input.current?.click() : setArmed(true))}
          className="min-h-11 flex-1 rounded-full border border-seam px-4 text-[15px] font-semibold text-muted"
        >
          {armed ? "Pick file (replaces all)" : "Restore"}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) restore(f);
          e.target.value = "";
        }}
      />
    </section>
  );
}
