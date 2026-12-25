"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { api, message, setMode } from "@/lib/client";
import type { Product, Settings } from "@/lib/types";

const Loading = () => <p className="grid h-dvh place-items-center text-muted">Membuka kasir…</p>;

// Keranjang dan tab aktif dibaca dari browser, jadi aplikasi hanya dirender di klien.
const App = dynamic(() => import("./app"), { ssr: false, loading: Loading });

type Initial = { settings: Settings; products: Product[] };
type Props = ({ mode: "server" } & Initial) | { mode: "local" };

export default function AppLoader(props: Props) {
  setMode(props.mode);
  const [initial, setInitial] = useState<Initial | null>(props.mode === "server" ? props : null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (initial) return;
    Promise.all([api<Settings>("/api/settings"), api<Product[]>("/api/products")])
      .then(([settings, products]) => setInitial({ settings, products }))
      .catch((e) => setError(message(e)));
  }, [initial]);

  if (error)
    return (
      <p role="alert" className="mx-auto grid min-h-dvh max-w-md content-center px-6 text-center font-semibold text-danger">
        {error}
      </p>
    );
  if (!initial) return <Loading />;
  return <App settings={initial.settings} products={initial.products} />;
}
