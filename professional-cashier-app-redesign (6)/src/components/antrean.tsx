"use client";

import { Check, Eraser, Printer, Volume2, X } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { api, message } from "@/lib/client";
import { orderLabel, rp, time } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useApp } from "./app";
import PayDialog from "./pay-dialog";
import { Badge, Button, Empty, LoadState, Page, Segmented } from "./ui";

function call(o: Order) {
  if (!("speechSynthesis" in window)) return false;
  const text = `Antrean nomor A ${o.queueNo}${o.customer === "Umum" ? "" : `, atas nama ${o.customer}`}. Pesanan sudah siap, silakan diambil.`;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "id-ID";
  u.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

export default function Antrean() {
  const { print, ask, toast } = useApp();
  const { data, error, mutate } = useSWR<Order[]>("/api/orders", api);
  const [tab, setTab] = useState<"ANTRI" | "SELESAI">("ANTRI");
  const [paying, setPaying] = useState<Order | null>(null);

  const waiting = data?.filter((o) => o.status === "ANTRI").reverse() ?? [];
  const done = data?.filter((o) => o.status === "SELESAI") ?? [];
  const list = tab === "ANTRI" ? waiting : done;

  async function finish(o: Order) {
    try {
      await api(`/api/orders/${o.id}`, "PATCH", { action: "done" });
      toast(`Antrean ${orderLabel(o)} selesai`);
    } catch (e) {
      toast(message(e), true);
    }
    void mutate();
  }

  return (
    <Page
      title="Antrean"
      actions={
        <>
          <Segmented
            label="Tampilkan"
            value={tab}
            onChange={setTab}
            options={[
              { value: "ANTRI", label: `Menunggu (${waiting.length})` },
              { value: "SELESAI", label: `Selesai (${done.length})` },
            ]}
          />
          {tab === "SELESAI" && done.length > 0 && (
            <Button
              onClick={() =>
                ask({
                  title: "Bersihkan antrean selesai?",
                  body: `${done.length} pesanan selesai disembunyikan dari layar antrean. Penjualannya tetap tercatat di Laporan.`,
                  action: "Bersihkan",
                  run: async () => {
                    await api("/api/orders", "DELETE");
                    await mutate();
                  },
                })
              }
            >
              <Eraser size={18} aria-hidden /> Bersihkan selesai
            </Button>
          )}
        </>
      }
    >
      {!data ? (
        <LoadState error={error} retry={() => void mutate()} />
      ) : !list.length ? (
        <Empty title={tab === "ANTRI" ? "Tidak ada yang menunggu" : "Belum ada yang selesai hari ini"}>
          Pesanan yang dimasukkan ke antrean dari Kasir akan tampil di sini.
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => (
            <li key={o.id} className="flex flex-col rounded-2xl border border-line bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-3xl font-extrabold tabular-nums">{orderLabel(o)}</p>
                  <p className="mt-0.5 font-semibold break-words">{o.customer}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge tone={o.paidAt ? "ok" : "wait"}>{o.paidAt ? "Lunas" : "Belum bayar"}</Badge>
                  <span className="text-sm text-muted">{time(o.createdAt)}</span>
                </div>
              </div>
              <ul className="my-4 flex-1 space-y-1.5 border-y border-line py-3">
                {o.items.map((i, n) => (
                  <li key={n} className="flex gap-3">
                    <span className="w-8 shrink-0 font-bold tabular-nums">{i.qty}×</span>
                    <span className="min-w-0 break-words">{i.name}</span>
                  </li>
                ))}
                {o.note && <li className="rounded-lg bg-wait-soft px-3 py-2 text-sm font-semibold text-wait">{o.note}</li>}
              </ul>
              <p className="mb-4 flex justify-between font-bold">
                Total <span className="tabular-nums">{rp(o.total)}</span>
              </p>
              <div className="flex gap-2">
                {o.status === "ANTRI" &&
                  (o.paidAt ? (
                    <Button variant="primary" className="flex-1" onClick={() => finish(o)}>
                      <Check size={18} aria-hidden /> Selesai
                    </Button>
                  ) : (
                    <Button variant="primary" className="flex-1" onClick={() => setPaying(o)}>
                      Terima bayar
                    </Button>
                  ))}
                {o.status === "ANTRI" && (
                  <Button className="px-3" title="Panggil dengan suara" aria-label={`Panggil ${orderLabel(o)}`} onClick={() => !call(o) && toast("Browser ini tidak mendukung suara", true)}>
                    <Volume2 size={18} aria-hidden />
                  </Button>
                )}
                <Button className="px-3" title="Cetak struk" aria-label={`Cetak struk ${orderLabel(o)}`} onClick={() => print({ kind: "order", data: o })}>
                  <Printer size={18} aria-hidden />
                </Button>
                {o.status === "ANTRI" && (
                  <Button
                    variant="danger"
                    className="px-3"
                    title="Batalkan"
                    aria-label={`Batalkan ${orderLabel(o)}`}
                    onClick={() =>
                      ask({
                        title: `Batalkan ${orderLabel(o)}?`,
                        body: o.paidAt
                          ? `Pesanan ini sudah dibayar ${rp(o.total)}. Kembalikan uangnya ke pelanggan. Nilainya dikeluarkan dari laporan.`
                          : "Pesanan keluar dari antrean dan tercatat sebagai batal di laporan.",
                        action: "Batalkan pesanan",
                        run: async () => {
                          await api(`/api/orders/${o.id}`, "PATCH", { action: "cancel" });
                          await mutate();
                        },
                      })
                    }
                  >
                    <X size={18} aria-hidden />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {paying && (
        <PayDialog
          total={paying.total}
          onClose={() => setPaying(null)}
          submit={async ({ method, received }) => {
            const o = await api<Order>(`/api/orders/${paying.id}`, "PATCH", { action: "pay", method, received });
            void mutate();
            return o;
          }}
        />
      )}
    </Page>
  );
}
