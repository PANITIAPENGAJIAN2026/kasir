export type Mode = "server" | "local";
let mode: Mode = "server";
export const setMode = (m: Mode) => {
  mode = m;
};
export const isLocal = () => mode === "local";

/** Panggilan jaringan langsung ke server. */
export async function remote<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Tidak terhubung ke server. Cek koneksi internet, lalu coba lagi.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Permintaan gagal. Coba lagi.");
  return json as T;
}

/** Semua komponen memanggil ini. Di mode perangkat, permintaan dilayani backend di browser. */
export async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  if (mode === "local") {
    const { localApi } = await import("./local-db");
    return (await localApi(url, method, body)) as T;
  }
  return remote<T>(url, method, body);
}

export function download(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  if (href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export async function downloadCsv(days: number) {
  const filename = `laporan-${days}-hari.csv`;
  if (mode !== "local") return download(`/api/report?days=${days}&format=csv`, filename);
  const { localCsv } = await import("./local-db");
  download(URL.createObjectURL(new Blob([await localCsv(days)], { type: "text/csv;charset=utf-8" })), filename);
}

export const message = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan.");

let lastPayload = "";
let lastRef = "";
/** Isi yang sama memakai ref yang sama, sehingga kirim ulang setelah koneksi putus tidak menggandakan transaksi. */
export function refFor(payload: unknown) {
  const key = JSON.stringify(payload);
  if (key !== lastPayload) {
    lastPayload = key;
    lastRef = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  return lastRef;
}
export const clearRef = () => {
  lastPayload = "";
};

let audio: AudioContext | undefined;
export function ding() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    const tone = (freq: number, at: number, length: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + at;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + length);
    };
    tone(659.25, 0, 0.25);
    tone(523.25, 0.22, 0.45);
  } catch {}
}

/** Perkecil foto di browser sebelum disimpan. */
export async function readImage(file: File, maxSize: number, type: "image/jpeg" | "image/png") {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("File ini tidak bisa dibaca sebagai gambar. Pakai JPG atau PNG.");
  });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL(type, 0.82);
  if (url.length > 1_400_000) throw new Error("Gambar terlalu besar. Pilih gambar lain.");
  return url;
}
