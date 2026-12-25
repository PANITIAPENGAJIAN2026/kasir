"use client";

import { Delete, KeyRound } from "lucide-react";
import { useState } from "react";
import { message } from "@/lib/client";
import type { User } from "@/lib/types";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export default function LockScreen({ onUnlock }: { onUnlock: (pin: string) => Promise<User> }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);

  async function submit(value: string) {
    setBusy(true);
    setError("");
    try {
      await onUnlock(value);
    } catch (e) {
      setError(message(e));
      setPin("");
      setShake((n) => n + 1);
      setBusy(false);
    }
  }

  const press = (k: string) => {
    if (busy) return;
    if (k === "⌫") setPin((p) => p.slice(0, -1));
    else if (pin.length < 12) {
      const next = pin + k;
      setPin(next);
      if (next.length === 4) void submit(next);
    }
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-6">
      <div className="text-center">
        <span className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-ink text-pupus">
          <KeyRound size={30} aria-hidden />
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight">Kasir Bianglala Snack</h1>
        <p className="mt-1 text-muted">Masukkan PIN untuk membuka kasir.</p>
      </div>

      <div key={shake} className="mx-auto flex gap-3" aria-live="polite">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`grid size-11 place-items-center rounded-xl border-2 text-xl font-bold tabular-nums ${
              i < pin.length ? "border-leaf bg-soft" : "border-line bg-white"
            }`}
          >
            {i < pin.length ? "•" : ""}
          </span>
        ))}
      </div>
      {error && <p role="alert" className="text-center font-semibold text-danger">{error}</p>}

      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((k, i) =>
          k === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={() => press(k)}
              className="flex min-h-16 items-center justify-center rounded-2xl border border-line bg-white text-2xl font-bold shadow-sm active:bg-soft"
            >
              {k === "⌫" ? <Delete size={22} aria-hidden /> : k}
            </button>
          ),
        )}
      </div>
      <p className="text-center text-sm text-muted">
        PIN awal pemilik <strong className="text-ink">1234</strong> dan kasir <strong className="text-ink">0000</strong>.
        Ubah segera dari tab Toko.
      </p>
    </main>
  );
}
