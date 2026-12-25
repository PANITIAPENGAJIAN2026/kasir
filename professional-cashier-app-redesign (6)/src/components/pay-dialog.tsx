"use client";

import { Banknote, Bluetooth, Check, MessageCircle, Printer, QrCode, Wallet } from "lucide-react";
import { useState } from "react";
import { message } from "@/lib/client";
import { orderLabel, rp } from "@/lib/format";
import type { Order, PaymentMethod } from "@/lib/types";
import { useApp } from "./app";
import { receiptText } from "./receipt";
import { Button, buttonClass, Field, Modal, NumberInput } from "./ui";

export type PayInput = { method: PaymentMethod; received: number; queue: boolean };

export default function PayDialog({
  total,
  canQueue,
  submit,
  onClose,
}: {
  total: number;
  canQueue?: boolean;
  submit: (input: PayInput) => Promise<Order>;
  onClose: () => void;
}) {
  const { settings, print, printerStatus } = useApp();
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  const [received, setReceived] = useState(0);
  const [queue, setQueue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState<Order | null>(null);

  if (paid) {
    const change = (paid.received ?? paid.total) - paid.total;
    return (
      <Modal title="Pembayaran berhasil" onClose={onClose}>
        <div className="text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-pupus text-ink">
            <Check size={28} strokeWidth={3} aria-hidden />
          </span>
          {paid.payment === "Cash" ? (
            <>
              <p className="mt-4 text-muted">Kembalian</p>
              <p className="text-4xl font-extrabold tabular-nums">{rp(change)}</p>
              <p className="mt-2 text-sm text-muted">
                Diterima {rp(paid.received ?? 0)} dari total {rp(paid.total)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 text-muted">Diterima lewat QRIS</p>
              <p className="text-4xl font-extrabold tabular-nums">{rp(paid.total)}</p>
            </>
          )}
          {paid.status === "ANTRI" && (
            <p className="mt-4 rounded-xl bg-wait-soft px-4 py-3 font-bold text-wait">
              Nomor antrean {orderLabel(paid)}
            </p>
          )}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => print({ kind: "order", data: paid })}>
            {printerStatus === "connected" ? (
              <>
                <Bluetooth size={18} aria-hidden /> Cetak Bluetooth
              </>
            ) : (
              <>
                <Printer size={18} aria-hidden /> Cetak struk
              </>
            )}
          </Button>
          <a
            className={buttonClass()}
            target="_blank"
            rel="noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(receiptText(paid, settings))}`}
          >
            <MessageCircle size={18} aria-hidden /> Kirim WA
          </a>
          <Button variant="primary" className="col-span-2 min-h-12" onClick={onClose} autoFocus>
            Selesai
          </Button>
        </div>
      </Modal>
    );
  }

  const quick = [...new Set([total, ...[10_000, 20_000, 50_000, 100_000].map((n) => Math.ceil(total / n) * n)])]
    .sort((a, b) => a - b)
    .slice(0, 6);
  const short = method === "Cash" && received < total;

  return (
    <Modal title="Pembayaran" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (short || busy) return;
          setBusy(true);
          setError("");
          try {
            setPaid(await submit({ method, received: method === "Cash" ? received : total, queue }));
          } catch (err) {
            setError(message(err));
          }
          setBusy(false);
        }}
      >
        <div className="flex items-baseline justify-between">
          <span className="text-muted">Total</span>
          <span className="text-3xl font-extrabold tabular-nums">{rp(total)}</span>
        </div>

        <div role="group" aria-label="Metode pembayaran" className="mt-4 grid grid-cols-2 gap-2">
          {(
            [
              ["Cash", "Tunai", Banknote],
              ["QRIS", "QRIS", QrCode],
              ["E-Wallet", "E-Wallet", Wallet],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={method === value}
              onClick={() => setMethod(value)}
              className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 font-bold ${method === value ? "border-leaf bg-soft text-leaf-dark" : "border-line text-muted"}`}
            >
              <Icon size={20} aria-hidden /> {label}
            </button>
          ))}
        </div>

        {method === "Cash" ? (
          <div className="mt-4">
            <Field label="Uang diterima (Rp)">
              <NumberInput value={received} onValue={setReceived} autoFocus placeholder="0" className="min-h-14 text-2xl! font-bold" />
            </Field>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {quick.map((n) => (
                <Button key={n} onClick={() => setReceived(n)} className="px-1 tabular-nums">
                  {n === total ? "Uang pas" : rp(n)}
                </Button>
              ))}
            </div>
            <div className="mt-4 flex justify-between rounded-xl bg-canvas px-4 py-3">
              <span className="text-muted">{received > 0 && short ? "Masih kurang" : "Kembalian"}</span>
              <strong className={`tabular-nums ${received > 0 && short ? "text-danger" : ""}`}>
                {rp(received ? Math.abs(received - total) : 0)}
              </strong>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-canvas p-4 text-center text-sm text-muted">
            {method === "E-Wallet" && "Pastikan transfer dari OVO, DANA, GoPay, atau aplikasi lain sudah masuk sebelum melanjutkan."}
            {method === "QRIS" && settings.qrisImage && (
              // eslint-disable-next-line @next/next/no-img-element -- data URL unggahan toko
              <img src={settings.qrisImage} alt="Kode QRIS toko" className="mx-auto mb-3 max-h-72 rounded-lg bg-white" />
            )}
            {method === "QRIS" &&
              (settings.qrisImage
                ? "Pastikan pembayaran sudah masuk sebelum melanjutkan."
                : "Minta pelanggan memindai QRIS toko, lalu pastikan pembayaran sudah masuk. Gambar QRIS bisa dipasang di tab Toko.")}
          </div>
        )}

        {canQueue && (
          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" checked={queue} onChange={(e) => setQueue(e.target.checked)} className="size-5 accent-leaf" />
            Pesanan perlu disiapkan, masukkan ke antrean
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="mt-4 min-h-14 w-full text-base" disabled={short || busy}>
          {busy ? "Menyimpan…" : method === "Cash" ? "Terima pembayaran" : "Pembayaran sudah masuk"}
        </Button>
      </form>
    </Modal>
  );
}
