"use client";

import { ChevronUp, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { api, clearRef, message, refFor } from "@/lib/client";
import { orderLabel, rp } from "@/lib/format";
import type { Order, Product } from "@/lib/types";
import { useApp } from "./app";
import PayDialog, { type PayInput } from "./pay-dialog";
import ShiftBar from "./shift-bar";
import { Button, Empty, Field, inputClass, Modal, NumberInput, ProductImage } from "./ui";

export type Cart = { qty: Record<string, number>; customer: string; note: string; discount: number; discountMode: "rp" | "%" };
export const emptyCart: Cart = { qty: {}, customer: "", note: "", discount: 0, discountMode: "rp" };

function Stepper({ product, qty, change }: { product: Product; qty: number; change: (d: number) => void }) {
  const b = "grid size-10 place-items-center rounded-lg";
  return (
    <div className="flex items-center">
      <button type="button" aria-label={`Kurangi ${product.name}`} onClick={() => change(-1)} className={`${b} bg-canvas hover:bg-line`}>
        <Minus size={17} aria-hidden />
      </button>
      <span className="min-w-9 text-center font-bold tabular-nums">{qty}</span>
      <button type="button" aria-label={`Tambah ${product.name}`} onClick={() => change(1)} className={`${b} bg-soft text-leaf-dark hover:bg-pupus`}>
        <Plus size={17} aria-hidden />
      </button>
    </div>
  );
}

export default function Kasir({ cart, setCart }: { cart: Cart; setCart: React.Dispatch<React.SetStateAction<Cart>> }) {
  const { products, toast, go } = useApp();
  const { mutate } = useSWRConfig();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cartOpen, setCartOpen] = useState(false);
  const [paying, setPaying] = useState<{ total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const categories = ["Semua", ...new Set(products.map((p) => p.category))];
  const activeCategory = categories.includes(category) ? category : "Semua";
  const shown = products.filter(
    (p) =>
      (activeCategory === "Semua" || p.category === activeCategory) &&
      p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const lines = products.filter((p) => cart.qty[p.id] > 0).map((p) => ({ p, qty: cart.qty[p.id] }));
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.qty * l.p.price, 0);
  const discount = cart.discountMode === "%" ? Math.min(subtotal, Math.round((subtotal * Math.min(100, Math.max(0, cart.discount))) / 100)) : Math.min(cart.discount, subtotal);
  const total = subtotal - discount;

  const change = (id: number, d: number) =>
    setCart((c) => {
      const qty: Record<string, number> = { ...c.qty, [id]: Math.min(9999, Math.max(0, (c.qty[id] ?? 0) + d)) };
      if (!qty[id]) delete qty[id];
      return { ...c, qty };
    });
  const set = (patch: Partial<Cart>) => setCart((c) => ({ ...c, ...patch }));

  async function save(pay: PayInput | null) {
    const payload = {
      items: lines.map((l) => ({ productId: l.p.id, qty: l.qty })),
      customer: cart.customer,
      note: cart.note,
      discount,
      queue: pay ? pay.queue : true,
      pay: pay && { method: pay.method, received: pay.received },
    };
    const order = await api<Order>("/api/orders", "POST", { ...payload, ref: refFor(payload) });
    clearRef();
    setCart(emptyCart);
    void mutate("/api/orders");
    return order;
  }

  async function queueUnpaid() {
    setBusy(true);
    try {
      const order = await save(null);
      setCartOpen(false);
      toast(`Masuk antrean ${orderLabel(order)}, belum dibayar`);
    } catch (e) {
      setCartOpen(false);
      toast(message(e), true);
    }
    setBusy(false);
  }

  const openPay = () => {
    if (!count) return;
    setCartOpen(false);
    setPaying({ total });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "F9") {
        e.preventDefault();
        openPay();
      } else if (e.key === "/" && !(e.target as HTMLElement).matches("input,textarea,select")) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const cartList = lines.length ? (
    <ul className="divide-y divide-line">
      {lines.map(({ p, qty }) => (
        <li key={p.id} className="py-3">
          <div className="flex justify-between gap-3 font-semibold">
            <span className="min-w-0 break-words">{p.name}</span>
            <span className="shrink-0 tabular-nums">{rp(p.price * qty)}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-sm text-muted tabular-nums">{rp(p.price)} / item</span>
            <Stepper product={p} qty={qty} change={(d) => change(p.id, d)} />
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="py-12 text-center text-sm text-muted">Ketuk menu untuk mulai mencatat pesanan.</p>
  );

  const cartFooter = (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Nama pelanggan">
          <input className={inputClass} maxLength={80} value={cart.customer} onChange={(e) => set({ customer: e.target.value })} placeholder="Umum" />
        </Field>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-muted">Diskon</span>
          <div className="flex gap-1 rounded-xl border border-line bg-white p-1">
            {(["rp", "%"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={cart.discountMode === m}
                onClick={() => set({ discountMode: m })}
                className={`min-h-9 flex-1 rounded-lg text-sm font-bold ${cart.discountMode === m ? "bg-ink text-white" : "text-muted"}`}
              >
                {m === "rp" ? "Rp" : "%"}
              </button>
            ))}
          </div>
          <div className="mt-2">
            <NumberInput
              aria-label={cart.discountMode === "%" ? "Diskon persen" : "Diskon rupiah"}
              value={cart.discount}
              onValue={(n) => set({ discount: cart.discountMode === "%" ? Math.min(100, n) : n })}
              placeholder={cart.discountMode === "%" ? "10" : "0"}
            />
          </div>
        </div>
      </div>
      <Field label="Catatan">
        <input className={inputClass} maxLength={300} value={cart.note} onChange={(e) => set({ note: e.target.value })} placeholder="Contoh: ambil jam 3" />
      </Field>
      {discount > 0 && (
        <div className="flex justify-between text-sm text-muted tabular-nums">
          <span>Subtotal {rp(subtotal)}</span>
          <span>Diskon -{rp(discount)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">Total</span>
        <span className="text-3xl font-extrabold tabular-nums">{rp(total)}</span>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button className="min-h-14" disabled={!count || busy} onClick={queueUnpaid}>
          Antre, bayar nanti
        </Button>
        <Button variant="primary" className="min-h-14 text-base" disabled={!count || busy} onClick={openPay}>
          Bayar <kbd className="hidden rounded bg-white/20 px-1.5 font-sans text-xs lg:inline">F9</kbd>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-full flex-col lg:grid lg:h-full lg:grid-cols-[minmax(0,1fr)_23.5rem]">
      <section className="flex-1 px-4 py-5 lg:min-h-0 lg:overflow-y-auto lg:px-7 lg:py-7">
        <ShiftBar />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Pilih menu</h1>
          <div className="relative w-full sm:w-72">
            <Search size={18} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              ref={search}
              type="search"
              aria-label="Cari menu"
              placeholder="Cari menu"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {categories.length > 2 && (
          <div role="group" aria-label="Kategori" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:px-1">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === activeCategory}
                onClick={() => setCategory(c)}
                className={`min-h-10 shrink-0 rounded-lg px-4 text-sm font-bold ${c === activeCategory ? "bg-ink text-white" : "border border-line bg-white text-muted hover:text-ink"}`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] lg:gap-4">
          {shown.map((p) => {
            const qty = cart.qty[p.id] ?? 0;
            return (
              <article key={p.id} className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white ${qty ? "border-leaf" : "border-transparent"}`}>
                <button type="button" onClick={() => change(p.id, 1)} aria-label={`Tambah ${p.name}, ${rp(p.price)}`} className="flex flex-1 flex-col text-left active:opacity-80">
                  <ProductImage product={p} className="aspect-[4/3] w-full" />
                  <span className="block px-3 pt-3 leading-snug font-semibold break-words">{p.name}</span>
                  <span className="block px-3 pt-1 pb-3 text-lg font-extrabold text-leaf-dark tabular-nums">{rp(p.price)}</span>
                </button>
                {qty > 0 && (
                  <div className="flex justify-between px-3 pb-3 [&>div]:w-full [&>div]:justify-between">
                    <Stepper product={p} qty={qty} change={(d) => change(p.id, d)} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
        {!shown.length &&
          (products.length ? (
            <Empty title="Menu tidak ditemukan">Coba kata lain atau pilih kategori Semua.</Empty>
          ) : (
            <Empty title="Belum ada menu">
              <p className="mb-4">Tambahkan produk pertama untuk mulai berjualan.</p>
              <Button variant="primary" onClick={() => go("toko")}>Tambah menu</Button>
            </Empty>
          ))}
      </section>

      <aside aria-label="Pesanan" className="hidden min-h-0 flex-col border-l border-line bg-white lg:flex">
        <div className="flex min-h-16 items-center justify-between px-5 pt-3">
          <h2 className="text-lg font-bold">Pesanan{count > 0 && ` (${count})`}</h2>
          {count > 0 && (
            <button type="button" onClick={() => setCart(emptyCart)} className="flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-danger hover:bg-danger-soft">
              <Trash2 size={16} aria-hidden /> Kosongkan
            </button>
          )}
        </div>
        <div className="min-h-24 flex-1 overflow-y-auto px-5">{cartList}</div>
        <div className="border-t border-line p-5">{cartFooter}</div>
      </aside>

      {count > 0 && (
        <div className="sticky bottom-0 p-3 lg:hidden">
          <button type="button" onClick={() => setCartOpen(true)} className="flex min-h-14 w-full items-center justify-between rounded-xl bg-leaf px-5 font-bold text-white shadow-lg">
            <span className="flex items-center gap-2"><ChevronUp size={18} aria-hidden /> Lihat pesanan ({count})</span>
            <span className="text-lg tabular-nums">{rp(total)}</span>
          </button>
        </div>
      )}
      {cartOpen && (
        <Modal title={`Pesanan (${count})`} onClose={() => setCartOpen(false)}>
          <div className="-mt-3 mb-4 border-b border-line">{cartList}</div>
          {cartFooter}
          {count > 0 && (
            <button type="button" onClick={() => { setCart(emptyCart); setCartOpen(false); }} className="mt-2 min-h-11 w-full text-sm font-semibold text-danger">
              Kosongkan pesanan
            </button>
          )}
        </Modal>
      )}
      {paying && <PayDialog total={paying.total} canQueue submit={save} onClose={() => setPaying(null)} />}
    </div>
  );
}
