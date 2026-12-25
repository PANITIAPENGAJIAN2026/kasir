"use client";

import { PackageOpen, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { api, message } from "@/lib/client";
import { num } from "@/lib/format";
import type { Product, StockItem, StockOverview } from "@/lib/types";
import { useApp } from "./app";
import { Button, Empty, Field, inputClass, NumberInput } from "./ui";

const UNITS = ["pcs", "g", "ml", "botol", "lembar", "bungkus"];

function StockForm({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState({ name: "", unit: "pcs", qty: 0, minQty: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_8rem_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.name.trim()) return setError("Isi nama bahan.");
        setBusy(true);
        setError("");
        try {
          await api("/api/stock", "POST", f);
          setF({ name: "", unit: "pcs", qty: 0, minQty: 0 });
          onSaved();
        } catch (err) {
          setError(message(err));
          setBusy(false);
        }
      }}
    >
      <Field label="Bahan baru">
        <input className={inputClass} maxLength={60} placeholder="Contoh: Cup 18 oz" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label="Satuan">
        <select className={inputClass} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
          {UNITS.map((u) => <option key={u}>{u}</option>)}
        </select>
      </Field>
      <Field label="Stok awal">
        <NumberInput value={f.qty} onValue={(qty) => setF({ ...f, qty })} />
      </Field>
      <Field label="Batas menipis">
        <NumberInput value={f.minQty} onValue={(minQty) => setF({ ...f, minQty })} />
      </Field>
      <div className="flex items-end pb-0.5">
        <Button type="submit" variant="primary" disabled={busy}>
          <Plus size={18} aria-hidden /> Tambah
        </Button>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-danger sm:col-span-5">{error}</p>}
    </form>
  );
}

function RecipeEditor({ products, overview, refresh }: { products: Product[]; overview: StockOverview; refresh: () => Promise<unknown> }) {
  const [productId, setProductId] = useState(products[0]?.id ?? 0);
  const [stockItemId, setStockItemId] = useState(overview.items[0]?.id ?? 0);
  const [qtyPer, setQtyPer] = useState(1);
  const [error, setError] = useState("");
  const current = overview.recipes.filter((r) => r.productId === productId);

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-muted">Resep: bahan yang dipakai setiap kali produk terjual</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_7rem_auto]">
        <Field label="Produk">
          <select className={inputClass} value={productId} onChange={(e) => setProductId(Number(e.target.value))}>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Bahan">
          <select className={inputClass} value={stockItemId} onChange={(e) => setStockItemId(Number(e.target.value))}>
            {overview.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </Field>
        <Field label="Jumlah per penjualan">
          <NumberInput value={qtyPer} onValue={setQtyPer} />
        </Field>
        <div className="flex items-end pb-0.5">
          <Button
            variant="primary"
            onClick={async () => {
              setError("");
              try {
                await api("/api/stock/recipes", "POST", { productId, stockItemId, qtyPer });
                await refresh();
              } catch (err) {
                setError(message(err));
              }
            }}
          >
            Simpan
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
      {current.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {current.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span>
                {r.stockName} <strong className="tabular-nums">{num(r.qtyPer)} {r.unit}</strong> per penjualan
              </span>
              <Button
                variant="danger"
                className="px-2.5"
                aria-label={`Hapus resep ${r.stockName}`}
                onClick={async () => {
                  await api("/api/stock/recipes", "DELETE", { productId, stockItemId: r.stockItemId });
                  await refresh();
                }}
              >
                <Trash2 size={16} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function StockCard() {
  const { products, toast } = useApp();
  const { data, mutate } = useSWR<StockOverview>("/api/stock", api);
  const [edits, setEdits] = useState<Record<number, { qty: number; minQty: number }>>({});

  const saveItem = async (item: StockItem) => {
    const edit = edits[item.id] ?? { qty: item.qty, minQty: item.minQty };
    if (edit.qty === item.qty && edit.minQty === item.minQty) return;
    try {
      await api(`/api/stock/${item.id}`, "PATCH", edit);
      setEdits((e) => {
        const next = { ...e };
        delete next[item.id];
        return next;
      });
      void mutate();
    } catch (err) {
      toast(message(err), true);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <PackageOpen size={19} aria-hidden /> Stok bahan
      </h2>
      <p className="mb-4 text-sm text-muted">
        Stok berkurang otomatis setiap penjualan terbayar, sesuai resep. Isi ulang dengan mengubah jumlahnya.
      </p>
      {!data ? (
        <p className="py-6 text-center text-sm text-muted">Memuat stok…</p>
      ) : (
        <div className="space-y-5">
          {!data.items.length && <Empty title="Belum ada bahan">Tambahkan cup, gula, perisa, dan bahan lain di bawah.</Empty>}
          <ul className="divide-y divide-line">
            {data.items.map((item) => {
              const edit = edits[item.id] ?? { qty: item.qty, minQty: item.minQty };
              return (
                <li key={item.id} className="grid grid-cols-[1fr_7rem_7rem_auto] items-end gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className={`text-sm ${item.low ? "font-bold text-danger" : "text-muted"}`}>
                      {item.low ? "Menipis! " : ""}Stok {num(item.qty)} {item.unit} (batas {num(item.minQty)})
                    </p>
                  </div>
                  <Field label="Stok">
                    <NumberInput
                      aria-label={`Stok ${item.name}`}
                      value={edit.qty}
                      onValue={(qty) => setEdits((e) => ({ ...e, [item.id]: { ...edit, qty } }))}
                      onBlur={() => void saveItem(item)}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  </Field>
                  <Field label="Batas">
                    <NumberInput
                      aria-label={`Batas menipis ${item.name}`}
                      value={edit.minQty}
                      onValue={(minQty) => setEdits((e) => ({ ...e, [item.id]: { ...edit, minQty } }))}
                      onBlur={() => void saveItem(item)}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  </Field>
                  <Button
                    variant="danger"
                    className="px-3"
                    aria-label={`Hapus ${item.name}`}
                    onClick={async () => {
                      await api(`/api/stock/${item.id}`, "DELETE");
                      void mutate();
                    }}
                  >
                    <Trash2 size={17} aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
          <StockForm onSaved={() => void mutate()} />
          {data.items.length > 0 && products.length > 0 && (
            <RecipeEditor products={products} overview={data} refresh={() => mutate()} />
          )}
        </div>
      )}
    </section>
  );
}
