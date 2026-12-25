"use client";

import { Check, MessageCircle, Printer, RefreshCw, Volume2 } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { api, ding } from "@/lib/client";
import { dateTime, rp, waNumber } from "@/lib/format";
import type { OnlineOrder } from "@/lib/types";
import { useApp } from "./app";
import { Badge, Button, buttonClass, Empty, LoadState, Page, Segmented } from "./ui";

export default function Online() {
  const { print, ask } = useApp();
  const { data, error, mutate, isValidating } = useSWR<OnlineOrder[]>("/api/online", api);
  const [tab, setTab] = useState<"BARU" | "LAIN">("BARU");
  const fresh = data?.filter((o) => o.status === "BARU") ?? [];
  const list = tab === "BARU" ? fresh : (data?.filter((o) => o.status !== "BARU") ?? []);

  return (
    <Page
      title="Pesanan online"
      actions={
        <>
          <Segmented label="Status" value={tab} onChange={setTab} options={[{ value: "BARU", label: `Baru (${fresh.length})` }, { value: "LAIN", label: "Selesai" }]} />
          <Button onClick={ding}>
            <Volume2 size={18} aria-hidden /> Tes suara
          </Button>
          <Button onClick={() => void mutate()} disabled={isValidating}>
            <RefreshCw size={18} aria-hidden className={isValidating ? "animate-spin" : ""} /> Muat ulang
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-muted">Diperbarui otomatis setiap 20 detik, dengan bunyi saat ada pesanan baru.</p>
      {data && error && (
        <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {error.message} Yang tampil adalah data terakhir.
        </p>
      )}
      {!data ? (
        <LoadState error={error} retry={() => void mutate()} />
      ) : !list.length ? (
        <Empty title={tab === "BARU" ? "Tidak ada pesanan baru" : "Belum ada pesanan selesai"} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => {
            const wa = waNumber(o.wa);
            return (
              <li key={o.idOrder} className="flex flex-col rounded-2xl border border-line bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold break-words">{o.nama}</h2>
                    <p className="text-sm text-muted">{o.idOrder}, {dateTime(o.waktu)}</p>
                  </div>
                  <Badge tone={o.status === "BARU" ? "wait" : "ok"}>{o.status === "BARU" ? "Baru" : "Selesai"}</Badge>
                </div>
                <ul className="my-4 flex-1 space-y-1.5 border-y border-line py-3">
                  {String(o.pesanan ?? "").split(/(?<=\(\d+x\)),\s*/).map((line, i) => <li key={i}>{line}</li>)}
                  {o.catatan && o.catatan !== "-" && (
                    <li className="rounded-lg bg-wait-soft px-3 py-2 text-sm font-semibold text-wait">{o.catatan}</li>
                  )}
                </ul>
                <p className="flex justify-between font-bold">
                  Total <span className="tabular-nums">{rp(o.total)}</span>
                </p>
                <p className="mt-1 mb-4 text-sm text-muted">{o.pengambilan}, bayar {o.pembayaran}</p>
                <div className="flex gap-2">
                  {o.status === "BARU" && (
                    <Button
                      variant="primary"
                      className="flex-1"
                      onClick={() =>
                        ask({
                          title: `Selesaikan ${o.idOrder}?`,
                          body: `Pesanan ${o.nama} ditandai selesai di Google Sheet dan ${rp(o.total)} dicatat sebagai penjualan. Pastikan pembayaran sudah diterima.`,
                          action: "Selesaikan",
                          run: async () => {
                            await api("/api/online", "POST", { id: o.idOrder });
                            await mutate();
                          },
                        })
                      }
                    >
                      <Check size={18} aria-hidden /> Selesai
                    </Button>
                  )}
                  <Button className="px-3" title="Cetak struk" aria-label={`Cetak struk ${o.idOrder}`} onClick={() => print({ kind: "online", data: o })}>
                    <Printer size={18} aria-hidden />
                  </Button>
                  {wa && (
                    <a className={`${buttonClass()} px-3!`} title="WhatsApp" aria-label={`WhatsApp ${o.nama}`} href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                      <MessageCircle size={18} aria-hidden />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
