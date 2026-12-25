"use client";

import { Banknote, CircleDollarSign, Lock, Play, ReceiptText } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { api, message } from "@/lib/client";
import { rp, time } from "@/lib/format";
import type { Shift } from "@/lib/types";
import { useApp } from "./app";
import { Button, Field, Modal, NumberInput, Segmented } from "./ui";

type ShiftsData = { current: Shift | null; history: Shift[] };

function OpenDialog({ onClose }: { onClose: () => void }) {
  const [cash, setCash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title="Buka kas" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api("/api/shifts", "POST", { openingCash: cash, note: "" });
            onClose();
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <Field label="Uang modal awal di laci (Rp)">
          <NumberInput value={cash} onValue={setCash} autoFocus placeholder="0" className="min-h-14 text-xl font-bold" />
        </Field>
        <p className="text-sm text-muted">Kas dibuka dari perangkat ini dan menjadi acuan hitungan uang tunai sampai ditutup.</p>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="min-h-12 w-full" disabled={busy}>
          {busy ? "Membuka…" : "Mulai shift"}
        </Button>
      </form>
    </Modal>
  );
}

function CloseDialog({ shift, onClose }: { shift: Shift; onClose: () => void }) {
  const { toast } = useApp();
  const [counted, setCounted] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const diff = counted - (shift.expectedCash ?? 0);
  return (
    <Modal title="Tutup kas" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api(`/api/shifts/${shift.id}/close`, "POST", { countedCash: counted, note: "" });
            toast("Kas ditutup");
            onClose();
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <dl className="space-y-2 rounded-xl bg-canvas p-4 text-sm [&>div]:flex [&>div]:justify-between [&_dd]:font-bold [&_dd]:tabular-nums [&_dt]:text-muted">
          <div><dt>Modal awal</dt><dd>{rp(shift.openingCash)}</dd></div>
          <div><dt>Penjualan tunai</dt><dd>{rp(shift.cashSales ?? 0)}</dd></div>
          <div><dt>Penjualan non-tunai</dt><dd>{rp(shift.otherSales ?? 0)}</dd></div>
          <div><dt>Pengeluaran</dt><dd>-{rp(shift.expensesTotal ?? 0)}</dd></div>
          <div className="border-t border-line pt-2"><dt>Seharusnya di laci</dt><dd>{rp(shift.expectedCash ?? 0)}</dd></div>
        </dl>
        <Field label="Uang tunai terhitung di laci (Rp)">
          <NumberInput value={counted} onValue={setCounted} autoFocus placeholder="0" className="min-h-14 text-xl font-bold" />
        </Field>
        {counted > 0 && (
          <p className={`text-sm font-semibold ${diff === 0 ? "text-leaf-dark" : diff > 0 ? "text-wait" : "text-danger"}`}>
            {diff === 0 ? "Uang cocok, tidak ada selisih." : diff > 0 ? `Lebih ${rp(diff)} dari hitungan.` : `Kurang ${rp(-diff)} dari hitungan.`}
          </p>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="dark" className="min-h-12 w-full" disabled={busy || counted <= 0}>
          {busy ? "Menutup…" : "Tutup shift"}
        </Button>
      </form>
    </Modal>
  );
}

function ExpenseDialog({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [category, setCategory] = useState("Bahan");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title="Catat pengeluaran" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!note.trim()) return setError("Tulis keterangan pengeluaran.");
          setBusy(true);
          setError("");
          try {
            await api("/api/expenses", "POST", { amount, note: note.trim(), category });
            onClose();
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <Field label="Jumlah (Rp)">
          <NumberInput value={amount} onValue={setAmount} autoFocus placeholder="0" />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-semibold text-muted">Kategori</p>
          <Segmented
            label="Kategori pengeluaran"
            value={category}
            onChange={setCategory}
            options={[
              { value: "Bahan", label: "Bahan" },
              { value: "Gas", label: "Gas" },
              { value: "Transportasi", label: "Transportasi" },
              { value: "Lainnya", label: "Lainnya" },
            ]}
          />
        </div>
        <Field label="Keterangan">
          <input className="min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: beli gula 2 kg" />
        </Field>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="min-h-12 w-full" disabled={busy || amount <= 0}>
          {busy ? "Menyimpan…" : "Simpan pengeluaran"}
        </Button>
      </form>
    </Modal>
  );
}

export default function ShiftBar() {
  const { isOwner, toast } = useApp();
  const { data, mutate } = useSWR<ShiftsData>("/api/shifts", api, { refreshInterval: 15_000 });
  const [dialog, setDialog] = useState<"open" | "close" | "expense" | null>(null);
  const current = data?.current ?? null;

  const dialogs = (
    <>
      {dialog === "open" && <OpenDialog onClose={() => { setDialog(null); void mutate(); }} />}
      {dialog === "close" && current && <CloseDialog shift={current} onClose={() => { setDialog(null); void mutate(); }} />}
      {dialog === "expense" && <ExpenseDialog onClose={() => { setDialog(null); void mutate(); }} />}
    </>
  );

  if (!current)
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-wait/40 bg-wait-soft px-4 py-3">
        <p className="flex items-center gap-2 font-semibold text-wait">
          <Banknote size={18} aria-hidden /> Kas belum dibuka untuk shift ini.
        </p>
        <div className="flex gap-2">
          <Button onClick={() => setDialog("expense")}><ReceiptText size={17} aria-hidden /> Pengeluaran</Button>
          <Button variant="dark" onClick={() => setDialog("open")}><Play size={17} aria-hidden /> Buka kas</Button>
        </div>
        {dialogs}
      </div>
    );

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3">
      <p className="text-sm">
        <strong>Kas dibuka {time(current.openedAt)}</strong>
        <span className="text-muted">
          {" "}· Modal {rp(current.openingCash)} · Tunai {rp(current.cashSales ?? 0)} · Pengeluaran {rp(current.expensesTotal ?? 0)}
        </span>
      </p>
      <div className="flex gap-2">
        <Button onClick={() => setDialog("expense")}><ReceiptText size={17} aria-hidden /> Pengeluaran</Button>
        {isOwner && (
          <Button variant="dark" onClick={() => setDialog("close")}><Lock size={17} aria-hidden /> Tutup kas</Button>
        )}
      </div>
      {dialogs}
    </div>
  );
}
