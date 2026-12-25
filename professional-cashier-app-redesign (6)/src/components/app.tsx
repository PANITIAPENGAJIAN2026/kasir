"use client";

import { Bell, ChartColumn, ClipboardList, LogOut, type LucideIcon, Settings2, ShoppingBasket, Store } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { api, ding, isLocal, message } from "@/lib/client";
import { printer, type PaperWidth, type PrinterStatus } from "@/lib/printer";
import type { OnlineOrder, Order, Product, Settings, User } from "@/lib/types";
import Antrean from "./antrean";
import Kasir, { type Cart, emptyCart } from "./kasir";
import LockScreen from "./lock-screen";
import Laporan from "./laporan";
import Online from "./online";
import { Receipt, type ReceiptDoc } from "./receipt";
import Toko from "./toko";
import { Button, Modal } from "./ui";
import Warung from "./warung";

type Confirm = { title: string; body: string; action: string; run: () => Promise<unknown> };
type Ctx = {
  settings: Settings;
  products: Product[];
  refreshSettings: () => Promise<unknown>;
  refreshProducts: () => Promise<unknown>;
  toast: (text: string, bad?: boolean) => void;
  ask: (c: Confirm) => void;
  print: (doc: ReceiptDoc) => void;
  user: User;
  isOwner: boolean;
  logout: () => Promise<void>;
  printerStatus: PrinterStatus;
  printerName: string;
  useBluetooth: boolean;
  setUseBluetooth: (v: boolean) => void;
  paperWidth: PaperWidth;
  setPaperWidth: (w: PaperWidth) => void;
  connectPrinter: () => Promise<void>;
  disconnectPrinter: () => Promise<void>;
  testPrinter: () => Promise<void>;
  go: (view: View) => void;
};
const AppContext = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppContext)!;

const NAV = [
  { id: "kasir", label: "Kasir", icon: ShoppingBasket },
  { id: "antrean", label: "Antrean", icon: ClipboardList },
  { id: "warung", label: "Warung", icon: Store },
  { id: "online", label: "Online", icon: Bell },
  { id: "laporan", label: "Laporan", icon: ChartColumn },
  { id: "toko", label: "Toko", icon: Settings2 },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[];
type View = (typeof NAV)[number]["id"];

const CART_KEY = "bianglala_cart";
function loadCart(): Cart {
  try {
    return { ...emptyCart, ...JSON.parse(localStorage.getItem(CART_KEY) ?? "{}") };
  } catch {
    return emptyCart;
  }
}

function Wheel() {
  return (
    <svg viewBox="4 3 24 26" className="size-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <circle cx="16" cy="14" r="8" />
      <path d="M16 6v16M8 14h16M10.3 8.3l11.4 11.4M21.7 8.3 10.3 19.7M16 14l-5 13M16 14l5 13" />
    </svg>
  );
}

function ConfirmDialog({ confirm, onClose }: { confirm: Confirm; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={confirm.title} onClose={onClose}>
      <p className="text-muted">{confirm.body}</p>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button onClick={onClose}>Kembali</Button>
        <Button
          variant="dark"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await confirm.run();
              onClose();
            } catch (e) {
              setError(message(e));
              setBusy(false);
            }
          }}
        >
          {busy ? "Memproses…" : confirm.action}
        </Button>
      </div>
    </Modal>
  );
}

export default function App(initial: { settings: Settings; products: Product[] }) {
  const [user, setUser] = useState<User | null>(null);
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    if (isLocal()) {
      queueMicrotask(() => {
        if (sessionStorage.getItem("bianglala_unlocked") === "1") {
          setUser({ id: 1, name: "Pemilik", role: "owner" });
          setLocked(false);
        }
      });
      return;
    }
    api<User>("/api/auth/me")
      .then((u) => {
        setUser(u);
        setLocked(false);
      })
      .catch(() => setLocked(true));
  }, []);

  async function unlock(pin: string): Promise<User> {
    if (isLocal()) {
      const { localPinVerify } = await import("@/lib/local-db");
      if (!(await localPinVerify(pin))) throw new Error("PIN salah. Coba lagi.");
      sessionStorage.setItem("bianglala_unlocked", "1");
      const u: User = { id: 1, name: "Pemilik", role: "owner" };
      setUser(u);
      setLocked(false);
      return u;
    }
    const u = await api<User>("/api/auth/login", "POST", { pin });
    setUser(u);
    setLocked(false);
    return u;
  }

  async function logout() {
    if (!isLocal()) await api("/api/auth/logout", "POST").catch(() => {});
    sessionStorage.removeItem("bianglala_unlocked");
    setUser(null);
    setLocked(true);
  }

  const [view, setView] = useState<View>(() => NAV.find((n) => `#${n.id}` === location.hash)?.id ?? "kasir");
  const [cart, setCart] = useState<Cart>(loadCart);
  const [toastState, setToast] = useState<{ text: string; bad?: boolean; id: number } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [doc, setDoc] = useState<{ doc: ReceiptDoc } | null>(null);
  const [printerStatus, setPrinterStatus] = useState<PrinterStatus>(printer.status);
  const [printerName, setPrinterName] = useState(printer.deviceName);
  const [useBluetooth, setUseBluetooth] = useState(() => localStorage.getItem("bianglala_printer_use") !== "0");
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(() => (localStorage.getItem("bianglala_printer_width") === "80" ? 80 : 58));
  const seen = useRef<Set<string> | null>(null);

  const settings = useSWR<Settings>("/api/settings", api, { fallbackData: initial.settings });
  const products = useSWR<Product[]>("/api/products", api, { fallbackData: initial.products });
  const queue = useSWR<Order[]>("/api/orders", api, { refreshInterval: 10_000 });

  const toast = useCallback((text: string, bad?: boolean) => setToast({ text, bad, id: Date.now() }), []);

  const online = useSWR<OnlineOrder[]>("/api/online", api, {
    refreshInterval: 20_000,
    refreshWhenHidden: true,
    onSuccess: (list) => {
      const fresh = list.filter((o) => o.status === "BARU").map((o) => o.idOrder);
      const added = seen.current ? fresh.filter((id) => !seen.current!.has(id)) : [];
      seen.current = new Set([...(seen.current ?? []), ...fresh]);
      if (added.length) {
        ding();
        toast(`${added.length} pesanan online baru masuk`);
      }
    },
  });

  const go = useCallback((v: View) => {
    history.replaceState(null, "", `#${v}`);
    setView(v);
  }, []);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    if (!toastState) return;
    const t = setTimeout(() => setToast(null), toastState.bad ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toastState]);
  useEffect(() => {
    if (doc) window.print();
  }, [doc]);
  useEffect(() => {
    printer.onStatus = (status, name) => {
      setPrinterStatus(status);
      setPrinterName(name);
    };
    return () => {
      printer.onStatus = null;
    };
  }, []);
  useEffect(() => {
    localStorage.setItem("bianglala_printer_use", useBluetooth ? "1" : "0");
  }, [useBluetooth]);
  useEffect(() => {
    localStorage.setItem("bianglala_printer_width", String(paperWidth));
  }, [paperWidth]);

  async function print(doc: ReceiptDoc) {
    const currentSettings = settings.data ?? initial.settings;
    if (useBluetooth && printerStatus === "connected") {
      try {
        await printer.printReceipt(doc, currentSettings, paperWidth);
        toast("Struk terkirim ke printer Bluetooth");
        return;
      } catch (e) {
        toast(`${message(e)} Membuka cetak browser.`, true);
      }
    }
    setDoc({ doc });
  }
  async function connectPrinter() {
    try {
      await printer.connect();
      toast("Printer Bluetooth terhubung");
    } catch (e) {
      toast(message(e), true);
    }
  }
  async function disconnectPrinter() {
    await printer.disconnect();
    toast("Printer Bluetooth diputuskan");
  }
  async function testPrinter() {
    try {
      await printer.printTest(settings.data ?? initial.settings, paperWidth);
      toast("Tes cetak terkirim");
    } catch (e) {
      toast(message(e), true);
    }
  }

  const counts: Partial<Record<View, number>> = {
    antrean: queue.data?.filter((o) => o.status === "ANTRI").length,
    online: online.data?.filter((o) => o.status === "BARU").length,
  };

  const ctx: Ctx = {
    user: user ?? { id: 1, name: "Pemilik", role: "owner" },
    isOwner: (user?.role ?? "owner") === "owner",
    logout,
    settings: settings.data ?? initial.settings,
    products: products.data ?? initial.products,
    refreshSettings: () => settings.mutate(),
    refreshProducts: () => products.mutate(),
    toast,
    ask: setConfirm,
    print,
    printerStatus,
    printerName,
    useBluetooth,
    setUseBluetooth,
    paperWidth,
    setPaperWidth,
    connectPrinter,
    disconnectPrinter,
    testPrinter,
    go,
  };

  if (locked) return <LockScreen onUnlock={unlock} />;

  const views: Record<View, () => ReactNode> = {
    kasir: () => <Kasir cart={cart} setCart={setCart} />,
    antrean: () => <Antrean />,
    warung: () => <Warung />,
    online: () => <Online />,
    laporan: () => <Laporan />,
    toko: () => <Toko />,
  };

  return (
    <AppContext.Provider value={ctx}>
      <div id="app" className="flex h-dvh flex-col lg:flex-row-reverse">
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{views[view]()}</main>

        <nav
          aria-label="Menu utama"
          className="on-dark grid shrink-0 grid-cols-6 bg-ink px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] text-white lg:flex lg:w-24 lg:flex-col lg:gap-1 lg:p-2"
        >
          <div className="hidden justify-center py-4 text-pupus lg:flex">
            <Wheel />
          </div>
          {NAV.filter((n) => n.id !== "toko" || ctx.isOwner).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={view === id ? "page" : undefined}
              onClick={() => go(id)}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold lg:min-h-[4.5rem] ${view === id ? "bg-pupus text-ink" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
            >
              <Icon size={21} aria-hidden />
              {label}
              {!!counts[id] && (
                <span className="absolute top-1 left-1/2 ml-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-[11px] leading-5 font-bold text-white">
                  {counts[id]}
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold text-white/75 hover:bg-white/10 hover:text-white lg:min-h-[4.5rem]"
          >
            <LogOut size={21} aria-hidden /> Keluar
          </button>
        </nav>

        {toastState && (
          <div
            key={toastState.id}
            role="status"
            className={`fixed top-4 left-1/2 z-50 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-lg ${toastState.bad ? "bg-danger" : "bg-ink"}`}
          >
            {toastState.text}
          </div>
        )}
        {confirm && <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />}
      </div>
      <div id="receipt">{doc && <Receipt doc={doc.doc} settings={ctx.settings} />}</div>
    </AppContext.Provider>
  );
}
