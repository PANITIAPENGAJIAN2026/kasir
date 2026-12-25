"use client";

import { MessageCircle, Plus, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { api, message } from "@/lib/client";
import { date, num, rp, waNumber } from "@/lib/format";
import type { Consignment } from "@/lib/types";
import { useApp } from "./app";
import { Badge, Button, buttonClass, Empty, Field, inputClass, LoadState, Modal, NumberInput, Page, Segmented } from "./ui";

function AddDialog({ shops, onClose, onSaved }: { shops: Consignment[]; onClose: () => void; onSaved: () => void }) {
  const { products } = useApp();
  const [f, setF] = useState({ shop: "", wa: "", product: products[0]?.name ?? "", price: 1500, qty: 10 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const names = [...new Set(shops.map((s) => s.shop))];
  return (
    <Modal title="Titipan baru" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!f.shop.trim() || !f.product || !f.price || !f.qty)
            return setError("Isi nama warung, produk, harga, dan jumlah titip.");
          setBusy(true);
          try {
            await api("/api/consignments", "POST", f);
            onSaved();
            onClose();
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <Field label="Nama warung atau pemilik">
          <input
            autoFocus
            list="daftar-warung"
            className={inputClass}
            maxLength={100}
            placeholder="Contoh: Warung Bu Rina"
            value={f.shop}
            onChange={(e) => {
              const shop = e.target.value;
              const known = shops.find((s) => s.shop === shop);
              setF({ ...f, shop, ...(known ? { wa: known.wa || f.wa, price: known.price } : {}) });
            }}
          />
          <datalist id="daftar-warung">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label="Produk">
          {products.length ? (
            <select className={inputClass} value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })}>
              {products.map((p) => <option key={p.id}>{p.name}</option>)}
            </select>
          ) : (
            <input className={inputClass} maxLength={100} value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Harga titip / pcs (Rp)">
            <NumberInput value={f.price} onValue={(price) => setF({ ...f, price })} />
          </Field>
          <Field label="Jumlah titip (pcs)">
            <NumberInput value={f.qty} onValue={(qty) => setF({ ...f, qty })} />
          </Field>
        </div>
        <Field label="Nomor WhatsApp (opsional)">
          <input type="tel" className={inputClass} maxLength={30} placeholder="0812…" value={f.wa} onChange={(e) => setF({ ...f, wa: e.target.value })} />
        </Field>
        <p className="flex justify-between text-sm">
          <span className="text-muted">Setoran bila laku semua</span>
          <strong className="tabular-nums">{rp(f.price * f.qty)}</strong>
        </p>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="min-h-12 w-full" disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan titipan"}
        </Button>
      </form>
    </Modal>
  );
}

function Card({ c, refresh }: { c: Consignment; refresh: () => Promise<unknown> }) {
  const { print, ask, toast } = useApp();
  const [returned, setReturned] = useState(c.returned);
  const active = c.status === "AKTIF";
  const back = Math.min(returned, c.qty);
  const sold = c.qty - back;
  const wa = waNumber(c.wa);
  const current = { ...c, returned: back };

  async function saveReturn() {
    setReturned(back);
    if (back === c.returned) return;
    try {
      await api(`/api/consignments/${c.id}`, "PATCH", { returned: back, settle: false });
    } catch (e) {
      toast(message(e), true);
    }
    void refresh();
  }

  return (
    <li className="flex flex-col rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold break-words">{c.shop}</h2>
          <p className="text-sm text-muted">{c.product}, {date(c.createdAt)}</p>
        </div>
        <Badge tone={active ? "wait" : "ok"}>{active ? "Aktif" : "Lunas"}</Badge>
      </div>
      <dl className="my-4 grid flex-1 grid-cols-3 items-end gap-3 border-y border-line py-4">
        <div>
          <dt className="text-sm text-muted">Titip</dt>
          <dd className="flex min-h-11 items-center text-xl font-bold tabular-nums">{num(c.qty)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Retur</dt>
          <dd className="flex min-h-11 items-center text-xl font-bold tabular-nums">
            {active ? (
              <NumberInput
                aria-label={`Retur ${c.shop}`}
                value={returned}
                onValue={setReturned}
                onBlur={saveReturn}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                placeholder="0"
              />
            ) : (
              num(c.returned)
            )}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Laku</dt>
          <dd className="flex min-h-11 items-center text-xl font-bold tabular-nums">{num(sold)}</dd>
        </div>
      </dl>
      <p className="mb-4 flex items-baseline justify-between gap-3">
        <span className="text-sm text-muted">Setoran, {rp(c.price)}/pcs</span>
        <strong className="text-xl tabular-nums">{rp(sold * c.price)}</strong>
      </p>
      <div className="flex gap-2">
        {active && (
          <Button
            variant="primary"
            className="flex-1"
            onClick={() =>
              ask({
                title: `Lunasi titipan ${c.shop}?`,
                body: `Laku ${sold} pcs, retur ${back} pcs. Setoran yang diterima ${rp(sold * c.price)}. Setelah lunas, jumlah retur tidak bisa diubah.`,
                action: "Setoran diterima",
                run: async () => {
                  await api(`/api/consignments/${c.id}`, "PATCH", { returned: back, settle: true });
                  await refresh();
                },
              })
            }
          >
            Lunasi
          </Button>
        )}
        <Button className="px-3" title="Cetak nota" aria-label={`Cetak nota ${c.shop}`} onClick={() => print({ kind: "consignment", data: current })}>
          <Printer size={18} aria-hidden />
        </Button>
        {wa && (
          <a className={`${buttonClass()} px-3!`} title="WhatsApp" aria-label={`WhatsApp ${c.shop}`} href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
            <MessageCircle size={18} aria-hidden />
          </a>
        )}
        <Button
          variant="danger"
          className="px-3"
          title="Hapus"
          aria-label={`Hapus titipan ${c.shop}`}
          onClick={() =>
            ask({
              title: `Hapus titipan ${c.shop}?`,
              body: "Data ini hilang permanen, termasuk setorannya di laporan.",
              action: "Hapus titipan",
              run: async () => {
                await api(`/api/consignments/${c.id}`, "DELETE");
                await refresh();
              },
            })
          }
        >
          <Trash2 size={18} aria-hidden />
        </Button>
      </div>
    </li>
  );
}

export default function Warung() {
  const { data, error, mutate } = useSWR<Consignment[]>("/api/consignments", api);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<"AKTIF" | "LUNAS">("AKTIF");
  const list = data?.filter((c) => c.status === tab) ?? [];
  const potential = data?.filter((c) => c.status === "AKTIF").reduce((s, c) => s + (c.qty - c.returned) * c.price, 0) ?? 0;

  return (
    <Page
      title="Titip warung"
      actions={
        <>
          <Segmented label="Status" value={tab} onChange={setTab} options={[{ value: "AKTIF", label: "Aktif" }, { value: "LUNAS", label: "Lunas" }]} />
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden /> Titipan baru
          </Button>
        </>
      }
    >
      {tab === "AKTIF" && potential > 0 && (
        <p className="mb-4 text-muted">
          Setoran yang belum diterima: <strong className="text-ink tabular-nums">{rp(potential)}</strong>
        </p>
      )}
      {!data ? (
        <LoadState error={error} retry={() => void mutate()} />
      ) : !list.length ? (
        <Empty title={tab === "AKTIF" ? "Tidak ada titipan aktif" : "Belum ada titipan lunas"}>
          Catat barang yang dititipkan, isi jumlah retur saat menagih, lalu lunasi.
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => <Card key={c.id} c={c} refresh={() => mutate()} />)}
        </ul>
      )}
      {adding && <AddDialog shops={data ?? []} onClose={() => setAdding(false)} onSaved={() => { setTab("AKTIF"); void mutate(); }} />}
    </Page>
  );
}
