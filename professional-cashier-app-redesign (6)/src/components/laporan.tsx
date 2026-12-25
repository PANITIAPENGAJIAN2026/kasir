"use client";

import { Download, Printer, X } from "lucide-react";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { api, downloadCsv, message } from "@/lib/client";
import { date, dateTime, orderLabel, rp, time } from "@/lib/format";
import type { Order, Report, Shift } from "@/lib/types";
import { useApp } from "./app";
import { Badge, Button, Empty, LoadState, Page, Segmented } from "./ui";

function Chart({ series }: { series: Report["series"] }) {
  const peak = Math.max(...series.map((s) => s.total), 1);
  const every = Math.ceil(series.length / 8);
  return (
    <div>
      <div className="flex h-44 items-end gap-1" role="img" aria-label={`Grafik omzet, tertinggi ${rp(peak > 1 ? peak : 0)}`}>
        {series.map((s, i) => (
          <div key={i} title={`${s.label}: ${rp(s.total)}`} className="flex h-full flex-1 items-end">
            <div className={`w-full rounded-t ${s.total ? "bg-leaf" : "bg-line"}`} style={{ height: `max(3px, ${(s.total / peak) * 100}%)` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1 text-xs text-muted" aria-hidden>
        {series.map((s, i) => (
          <span key={i} className="relative h-4 flex-1">
            {i % every === 0 && <span className="absolute left-0 whitespace-nowrap">{s.label}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

const status = (o: Order) =>
  o.status === "BATAL" ? <Badge tone="bad">Batal</Badge> : o.paidAt ? <Badge tone="ok">Lunas</Badge> : <Badge tone="wait">Belum bayar</Badge>;

export default function Laporan() {
  const { print, ask, toast } = useApp();
  const { mutate: mutateAll } = useSWRConfig();
  const [days, setDays] = useState(1);
  const { data, error, mutate } = useSWR<Report>(`/api/report?days=${days}`, api, { keepPreviousData: true });
  const shifts = useSWR<{ current: Shift | null; history: Shift[] }>("/api/shifts", api);
  const maxTop = data?.top[0]?.qty ?? 1;

  return (
    <Page
      title="Laporan"
      actions={
        <>
          <Segmented label="Rentang" value={days} onChange={setDays} options={[{ value: 1, label: "Hari ini" }, { value: 7, label: "7 hari" }, { value: 30, label: "30 hari" }]} />
          <Button onClick={() => downloadCsv(days).catch((e) => toast(message(e), true))}>
            <Download size={18} aria-hidden /> Unduh CSV
          </Button>
        </>
      }
    >
      {!data ? (
        <LoadState error={error} retry={() => void mutate()} />
      ) : (
        <div className="space-y-4">
          <section className="grid gap-6 rounded-2xl border border-line bg-white p-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:p-6">
            <div>
              <h2 className="text-muted">Omzet penjualan</h2>
              <p className="text-4xl font-extrabold tabular-nums">{rp(data.revenue)}</p>
              <dl className="mt-5 space-y-2 text-sm [&>div]:flex [&>div]:justify-between [&_dd]:font-bold [&_dd]:tabular-nums [&_dt]:text-muted">
                <div><dt>Transaksi lunas</dt><dd>{data.count}</dd></div>
                <div><dt>Rata-rata per transaksi</dt><dd>{rp(data.count ? Math.round(data.revenue / data.count) : 0)}</dd></div>
                {data.payments.map((p) => (
                  <div key={p.name}><dt>{p.name === "Cash" ? "Tunai" : p.name}</dt><dd>{rp(p.total)}</dd></div>
                ))}
                <div className="border-t border-line pt-2"><dt>Setoran warung (terpisah)</dt><dd>{rp(data.settled)}</dd></div>
              </dl>
            </div>
            <Chart series={data.series} />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
            <section className="rounded-2xl border border-line bg-white">
              <h2 className="px-5 pt-5 pb-2 text-lg font-bold">Riwayat transaksi</h2>
              {!data.orders.length ? (
                <div className="p-5"><Empty title="Belum ada transaksi">Penjualan dari Kasir akan tercatat di sini.</Empty></div>
              ) : (
                <ul className="divide-y divide-line">
                  {data.orders.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                      <div className="min-w-0 flex-1 basis-52">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          {orderLabel(o)} {o.customer} {status(o)}
                        </p>
                        <p className="text-sm break-words text-muted">
                          {dateTime(o.createdAt)}{o.channel === "online" && ", online"}. {o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                        </p>
                      </div>
                      <strong className={`tabular-nums ${o.status === "BATAL" ? "text-muted line-through" : ""}`}>{rp(o.total)}</strong>
                      <div className="ml-auto flex gap-1">
                        <Button className="px-3" title="Cetak ulang struk" aria-label={`Cetak ulang ${orderLabel(o)}`} onClick={() => print({ kind: "order", data: o })}>
                          <Printer size={17} aria-hidden />
                        </Button>
                        <Button
                          variant="danger"
                          className="px-3"
                          title="Batalkan transaksi"
                          aria-label={`Batalkan ${orderLabel(o)}`}
                          disabled={o.status === "BATAL"}
                          onClick={() =>
                            ask({
                              title: `Batalkan transaksi ${orderLabel(o)}?`,
                              body: `${rp(o.total)} dikeluarkan dari omzet. Catatannya tetap ada dengan status batal.`,
                              action: "Batalkan transaksi",
                              run: async () => {
                                await api(`/api/orders/${o.id}`, "PATCH", { action: "cancel" });
                                await Promise.all([mutate(), mutateAll("/api/orders")]);
                              },
                            })
                          }
                        >
                          <X size={17} aria-hidden />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {data.orders.length === 100 && (
                <p className="border-t border-line px-5 py-3 text-sm text-muted">Menampilkan 100 transaksi terbaru. Unduh CSV untuk data lengkap.</p>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-white p-5">
              <h2 className="mb-4 text-lg font-bold">Produk terlaris</h2>
              {data.top.length ? (
                <ol className="space-y-4">
                  {data.top.map((t) => (
                    <li key={t.name}>
                      <p className="mb-1.5 flex justify-between gap-3 text-sm">
                        <span className="min-w-0 font-semibold break-words">{t.name}</span>
                        <span className="shrink-0 tabular-nums">{t.qty} terjual</span>
                      </p>
                      <div className="h-2 rounded-full bg-canvas">
                        <div className="h-full rounded-full bg-pupus" style={{ width: `${(t.qty / maxTop) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">Belum ada penjualan pada rentang ini.</p>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="mb-4 text-lg font-bold">Riwayat kas</h2>
          {!shifts.data ? (
            <p className="text-sm text-muted">Memuat riwayat kas…</p>
          ) : shifts.data.history.length ? (
            <ul className="divide-y divide-line">
              {shifts.data.history.map((sh) => (
                <li key={sh.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold">
                      {date(sh.openedAt)}, {time(sh.openedAt)}
                      {sh.closedAt ? ` – ${time(sh.closedAt)}` : " (masih terbuka)"}
                    </p>
                    <p className="text-muted">
                      Modal {rp(sh.openingCash)} · Penjualan {rp(sh.totalSales ?? 0)} · Pengeluaran {rp(sh.expensesTotal ?? 0)}
                    </p>
                  </div>
                  {sh.status === "closed" && (
                    <span className={`font-bold tabular-nums ${sh.difference === 0 ? "text-leaf-dark" : sh.difference && sh.difference > 0 ? "text-wait" : "text-danger"}`}>
                      {sh.difference === 0 ? "Cocok" : sh.difference && sh.difference > 0 ? `Lebih ${rp(sh.difference)}` : `Kurang ${rp(-(sh.difference ?? 0))}`}
                    </span>
                  )}
                  <span className="font-bold tabular-nums">Hitungan {rp(sh.expectedCash ?? 0)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Belum ada shift. Buka kas dari tab Kasir.</p>
            )}
          </section>
        </div>
      )}
    </Page>
  );
}
