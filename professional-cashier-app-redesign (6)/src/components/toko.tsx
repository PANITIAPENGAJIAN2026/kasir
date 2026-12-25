"use client";

import { Bluetooth, BluetoothOff, Cloud, Download, HardDrive, ImagePlus, KeyRound, Pencil, Plus, Printer, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { api, download, isLocal, message, readImage } from "@/lib/client";
import StockCard from "./stock-card";
import { rp } from "@/lib/format";
import type { Product, Settings } from "@/lib/types";
import { useApp } from "./app";
import { Button, Empty, Field, inputClass, Modal, NumberInput, Page, ProductImage, Segmented } from "./ui";

function ImagePicker({
  label,
  max,
  type,
  onPick,
  onError,
}: {
  label: string;
  max: number;
  type: "image/jpeg" | "image/png";
  onPick: (url: string) => void;
  onError: (text: string) => void;
}) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-bold focus-within:outline-3 focus-within:outline-leaf hover:bg-canvas">
      <ImagePlus size={18} aria-hidden /> {label}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const input = e.target;
          const file = input.files?.[0];
          if (!file) return;
          try {
            onPick(await readImage(file, max, type));
            onError("");
          } catch (err) {
            onError(message(err));
          }
          input.value = "";
        }}
      />
    </label>
  );
}

function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { products, refreshProducts, toast } = useApp();
  const [f, setF] = useState({
    name: product?.name ?? "",
    price: product?.price ?? 0,
    category: product?.category ?? "",
    image: product?.image ?? null,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={product ? "Ubah menu" : "Menu baru"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!f.name.trim() || !f.price) return setError("Isi nama produk dan harganya.");
          setBusy(true);
          try {
            await api(product ? `/api/products/${product.id}` : "/api/products", product ? "PATCH" : "POST", {
              ...f,
              category: f.category.trim() || "Lainnya",
            });
            await refreshProducts();
            toast("Menu disimpan");
            onClose();
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <div className="flex items-center gap-4">
          <ProductImage product={{ name: f.name || "?", image: f.image }} className="h-24 w-32 shrink-0 rounded-xl" />
          <div className="flex flex-col items-start gap-1">
            <ImagePicker label={f.image ? "Ganti foto" : "Pilih foto"} max={640} type="image/jpeg" onPick={(image) => setF((x) => ({ ...x, image }))} onError={setError} />
            {f.image && (
              <button type="button" className="min-h-10 px-2 text-sm font-semibold text-danger" onClick={() => setF({ ...f, image: null })}>
                Hapus foto
              </button>
            )}
          </div>
        </div>
        <Field label="Nama produk">
          <input autoFocus={!product} className={inputClass} maxLength={100} placeholder="Contoh: Popcorn 22 oz" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Harga (Rp)">
            <NumberInput value={f.price} onValue={(price) => setF({ ...f, price })} placeholder="7.000" />
          </Field>
          <Field label="Kategori">
            <input list="daftar-kategori" className={inputClass} maxLength={40} placeholder="Lainnya" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
            <datalist id="daftar-kategori">{[...new Set(products.map((p) => p.category))].map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="min-h-12 w-full" disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan menu"}
        </Button>
      </form>
    </Modal>
  );
}

function StoreForm() {
  const { settings, refreshSettings, toast } = useApp();
  const [f, setF] = useState<Settings>(settings);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const text = (key: "name" | "address" | "phone" | "footer", label: string, max: number) => (
    <Field label={label}>
      <input className={inputClass} maxLength={max} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </Field>
  );
  return (
    <form
      className="space-y-4 rounded-2xl border border-line bg-white p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.name.trim()) return setError("Nama toko tidak boleh kosong.");
        setBusy(true);
        setError("");
        try {
          await api("/api/settings", "PUT", f);
          await refreshSettings();
          toast("Profil toko disimpan");
        } catch (err) {
          setError(message(err));
        }
        setBusy(false);
      }}
    >
      <h2 className="text-lg font-bold">Profil toko dan struk</h2>
      {text("name", "Nama toko", 60)}
      {text("address", "Alamat", 160)}
      {text("phone", "Telepon", 40)}
      {text("footer", "Pesan di bawah struk", 160)}
      <div>
        <p className="mb-1.5 text-sm font-semibold text-muted">QRIS toko, tampil saat pembayaran</p>
        {f.qrisImage && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL unggahan
          <img src={f.qrisImage} alt="QRIS toko" className="mb-2 max-h-48 rounded-xl border border-line" />
        )}
        <div className="flex flex-wrap gap-2">
          <ImagePicker label={f.qrisImage ? "Ganti QRIS" : "Unggah QRIS"} max={900} type="image/png" onPick={(qrisImage) => setF((x) => ({ ...x, qrisImage }))} onError={setError} />
          {f.qrisImage && <Button variant="danger" onClick={() => setF({ ...f, qrisImage: null })}>Hapus</Button>}
        </div>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <Button type="submit" variant="dark" className="w-full" disabled={busy}>
        {busy ? "Menyimpan…" : "Simpan profil"}
      </Button>
    </form>
  );
}

function DataCard() {
  const { ask, toast } = useApp();
  if (!isLocal())
    return (
      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Cloud size={19} aria-hidden /> Data tersinkron
        </h2>
        <p className="mt-1 text-sm text-muted">Tersimpan di database server, sama di semua perangkat kasir.</p>
      </section>
    );
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <HardDrive size={19} aria-hidden /> Data di perangkat ini
      </h2>
      <p className="mt-1 text-sm text-muted">
        Seperti aplikasi lama, data tersimpan di browser ini saja. Unduh cadangan secara rutin. Isi{" "}
        <code className="font-semibold text-ink">DATABASE_URL</code> di hosting agar data tersinkron ke semua perangkat.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={async () => {
            try {
              const { exportBackup } = await import("@/lib/local-db");
              const blob = new Blob([await exportBackup()], { type: "application/json" });
              download(URL.createObjectURL(blob), `bianglala-cadangan-${new Date().toISOString().slice(0, 10)}.json`);
            } catch (e) {
              toast(message(e), true);
            }
          }}
        >
          <Download size={18} aria-hidden /> Unduh cadangan
        </Button>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-bold focus-within:outline-3 focus-within:outline-leaf hover:bg-canvas">
          <Upload size={18} aria-hidden /> Pulihkan
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const input = e.target;
              const file = input.files?.[0];
              input.value = "";
              if (!file) return;
              ask({
                title: "Pulihkan dari cadangan?",
                body: `Semua data di perangkat ini diganti dengan isi "${file.name}". Data yang belum dicadangkan akan hilang.`,
                action: "Pulihkan data",
                run: async () => {
                  const { importBackup } = await import("@/lib/local-db");
                  await importBackup(await file.text());
                  location.reload();
                },
              });
            }}
          />
        </label>
      </div>
    </section>
  );
}

function PrinterCard() {
  const { printerStatus, printerName, useBluetooth, setUseBluetooth, paperWidth, setPaperWidth, connectPrinter, disconnectPrinter, testPrinter } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Bluetooth size={19} aria-hidden /> Printer Bluetooth
      </h2>
      {printerStatus === "unsupported" ? (
        <p className="mt-1 text-sm text-muted">
          Browser ini tidak mendukung Bluetooth. Gunakan Chrome atau Edge di Android, Windows, atau macOS. Di iPhone, pakai tombol cetak struk biasa.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm">
            Status:{" "}
            <strong className={printerStatus === "connected" ? "text-leaf-dark" : "text-wait"}>
              {printerStatus === "connected"
                ? `Terhubung${printerName ? `: ${printerName}` : ""}`
                : printerStatus === "connecting"
                  ? "Menghubungkan…"
                  : "Belum terhubung"}
            </strong>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {printerStatus === "connected" ? (
              <Button disabled={busy} onClick={() => run(disconnectPrinter)}>
                <BluetoothOff size={18} aria-hidden /> Putuskan
              </Button>
            ) : (
              <Button variant="primary" disabled={busy} onClick={() => run(connectPrinter)}>
                <Bluetooth size={18} aria-hidden /> {busy ? "Menghubungkan…" : "Hubungkan printer"}
              </Button>
            )}
            <Button disabled={busy || printerStatus !== "connected"} onClick={() => run(testPrinter)}>
              <Printer size={18} aria-hidden /> Tes cetak
            </Button>
          </div>
          <div className="mt-5">
            <p className="mb-1.5 text-sm font-semibold text-muted">Lebar kertas</p>
            <Segmented
              label="Lebar kertas"
              value={paperWidth}
              onChange={setPaperWidth}
              options={[
                { value: 58, label: "58 mm" },
                { value: 80, label: "80 mm" },
              ]}
            />
          </div>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" checked={useBluetooth} onChange={(e) => setUseBluetooth(e.target.checked)} className="size-5 accent-leaf" />
            Cetak struk langsung ke printer Bluetooth
          </label>
          <p className="mt-2 text-sm text-muted">
            Saat terhubung, semua tombol cetak struk dan nota memakai printer ini. Jika gagal, cetak browser dibuka sebagai cadangan. Printer harus mendukung Bluetooth BLE, bukan Bluetooth klasik.
          </p>
        </>
      )}
    </section>
  );
}

function SecurityCard() {
  const { toast } = useApp();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <KeyRound size={19} aria-hidden /> Keamanan dan PIN
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted">
        PIN awal pemilik <strong className="text-ink">1234</strong> dan kasir <strong className="text-ink">0000</strong>.
        Ubah PIN Anda di sini. Kasir tidak bisa membuka menu dan pengaturan ini.
      </p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (f.next.length < 4) return setError("PIN baru minimal 4 angka.");
          if (f.next !== f.confirm) return setError("Konfirmasi PIN tidak sama.");
          if (f.current === f.next) return setError("PIN baru harus berbeda dari PIN lama.");
          setBusy(true);
          setError("");
          try {
            if (isLocal()) {
              const { localPinChange } = await import("@/lib/local-db");
              await localPinChange(f.current, f.next);
            } else {
              await api("/api/auth/pin", "POST", { current: f.current, next: f.next });
            }
            setF({ current: "", next: "", confirm: "" });
            toast("PIN diubah");
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <Field label="PIN lama">
          <input type="password" inputMode="numeric" autoComplete="current-password" className={inputClass} maxLength={12} value={f.current} onChange={(e) => setF({ ...f, current: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="PIN baru">
          <input type="password" inputMode="numeric" autoComplete="new-password" className={inputClass} maxLength={12} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Ulangi PIN baru">
          <input type="password" inputMode="numeric" autoComplete="new-password" className={inputClass} maxLength={12} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value.replace(/\D/g, "") })} />
        </Field>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" variant="dark" className="w-full" disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan PIN baru"}
        </Button>
      </form>
    </section>
  );
}

export default function Toko() {
  const { products, ask, refreshProducts } = useApp();
  const [editing, setEditing] = useState<{ product: Product | null } | null>(null);
  return (
    <Page
      title="Menu dan toko"
      actions={
        <Button variant="primary" onClick={() => setEditing({ product: null })}>
          <Plus size={18} aria-hidden /> Menu baru
        </Button>
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="rounded-2xl border border-line bg-white">
          <h2 className="px-5 pt-5 pb-2 text-lg font-bold">Daftar menu ({products.length})</h2>
          {!products.length && <div className="p-5"><Empty title="Belum ada menu">Tambahkan produk agar bisa dijual di Kasir.</Empty></div>}
          <ul className="divide-y divide-line">
            {products.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <ProductImage product={p} className="h-14 w-[4.5rem] shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{p.name}</p>
                  <p className="text-sm text-muted">
                    <span className="font-bold text-ink tabular-nums">{rp(p.price)}</span>, {p.category}
                  </p>
                </div>
                <Button className="px-3" title="Ubah" aria-label={`Ubah ${p.name}`} onClick={() => setEditing({ product: p })}>
                  <Pencil size={17} aria-hidden />
                </Button>
                <Button
                  variant="danger"
                  className="px-3"
                  title="Hapus"
                  aria-label={`Hapus ${p.name}`}
                  onClick={() =>
                    ask({
                      title: `Hapus ${p.name}?`,
                      body: "Menu hilang dari Kasir. Riwayat penjualannya tetap tersimpan.",
                      action: "Hapus menu",
                      run: async () => {
                        await api(`/api/products/${p.id}`, "DELETE");
                        await refreshProducts();
                      },
                    })
                  }
                >
                  <Trash2 size={17} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-4">
          <StoreForm />
          <SecurityCard />
          <PrinterCard />
          <DataCard />
        </div>
      </div>
      <div className="mt-4 lg:grid lg:grid-cols-2 lg:gap-4">
        <StockCard />
        <div />
      </div>
      {editing && <ProductDialog product={editing.product} onClose={() => setEditing(null)} />}
    </Page>
  );
}
