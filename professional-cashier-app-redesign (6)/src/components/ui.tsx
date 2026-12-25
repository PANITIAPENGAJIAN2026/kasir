"use client";

import { X } from "lucide-react";
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useEffect, useRef } from "react";
import { num } from "@/lib/format";
import type { Product } from "@/lib/types";

const variants = {
  primary: "bg-leaf text-white hover:bg-leaf-dark",
  dark: "bg-ink text-white hover:bg-ink/85",
  outline: "border border-line bg-white hover:bg-canvas",
  danger: "bg-danger-soft text-danger hover:bg-danger hover:text-white",
};
const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap transition-colors disabled:opacity-45";

export const buttonClass = (variant: keyof typeof variants = "outline") => `${buttonBase} ${variants[variant]}`;

export function Button({
  variant = "outline",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export const inputClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-line bg-white px-3 text-base text-ink placeholder:text-muted/70";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

export function NumberInput({
  value,
  onValue,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number;
  onValue: (n: number) => void;
}) {
  return (
    <input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      className={`${inputClass} tabular-nums ${className}`}
      value={value ? num(value) : ""}
      onChange={(e) => onValue(Number(e.target.value.replace(/\D/g, "").slice(0, 9)))}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`mx-auto mt-auto mb-0 max-h-[94dvh] w-full rounded-t-2xl bg-white text-ink backdrop:bg-ink/55 sm:mb-auto sm:rounded-2xl ${wide ? "max-w-2xl" : "max-w-md"}`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white py-3 pr-3 pl-5">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 place-items-center rounded-xl hover:bg-canvas">
          <X size={20} />
        </button>
      </div>
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-5 lg:px-8 lg:py-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Badge({ tone, children }: { tone: "wait" | "ok" | "bad"; children: ReactNode }) {
  const tones = { wait: "bg-wait-soft text-wait", ok: "bg-soft text-leaf-dark", bad: "bg-danger-soft text-danger" };
  return <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${tones[tone]}`}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function LoadState({ error, retry }: { error?: Error; retry: () => void }) {
  if (!error) return <p className="py-14 text-center text-muted">Memuat data…</p>;
  return (
    <div role="alert" className="rounded-2xl bg-danger-soft p-6 text-center text-danger">
      <p className="mb-3 font-semibold">{error.message}</p>
      <Button onClick={retry}>Coba lagi</Button>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl border border-line bg-white p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-lg px-3.5 text-sm font-bold whitespace-nowrap ${o.value === value ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ProductImage({ product, className = "" }: { product: Pick<Product, "name" | "image">; className?: string }) {
  if (product.image)
    // eslint-disable-next-line @next/next/no-img-element -- sumber bisa berupa data URL unggahan
    return <img src={product.image} alt="" className={`bg-soft object-cover ${className}`} />;
  return (
    <span aria-hidden className={`grid place-items-center bg-soft text-xl font-extrabold text-leaf ${className}`}>
      {product.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
