import { date, dateTime, num, orderLabel, rp } from "./format";
import type { Consignment, OnlineOrder, Order, Settings } from "./types";

/* ---------- Tipe Web Bluetooth (tidak ada di lib.dom) ---------- */

declare global {
  interface Navigator {
    bluetooth?: BluetoothApi;
  }
  interface BluetoothApi {
    requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice>;
  }
  interface BluetoothRequestDeviceOptions {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }
  interface BluetoothDevice extends EventTarget {
    id: string;
    name?: string;
    gatt?: BluetoothRemoteGATTServer;
    addEventListener(type: string, listener: () => void): void;
  }
  interface BluetoothRemoteGATTServer {
    device: BluetoothDevice;
    connected: boolean;
    connect(): Promise<BluetoothRemoteGATTServer>;
    disconnect(): Promise<void>;
    getPrimaryService(uuid: string): Promise<BluetoothRemoteGATTService>;
  }
  interface BluetoothRemoteGATTService {
    device: BluetoothDevice;
    getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>;
  }
  interface BluetoothRemoteGATTCharacteristic {
    uuid: string;
    service: BluetoothRemoteGATTService;
    properties: { read?: boolean; write?: boolean; writeWithoutResponse?: boolean };
    writeValue(data: Uint8Array<ArrayBuffer>): Promise<void>;
    writeValueWithoutResponse(data: Uint8Array<ArrayBuffer>): Promise<void>;
  }
}

export type PrinterStatus = "unsupported" | "idle" | "connecting" | "connected";
export type PaperWidth = 58 | 80;

export type PrintDoc =
  | { kind: "order"; data: Order }
  | { kind: "consignment"; data: Consignment }
  | { kind: "online"; data: OnlineOrder };

/* ---------- ESC/POS ---------- */

const encoder = new TextEncoder();

/** Printer thermal umumnya hanya membaca karakter ASCII. */
function ascii(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/×/g, "x")
    .replace(/[–—]/g, "-")
    .replace(/[•·]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7e]/g, "?");
}

function wrap(text: string, width: number): string[] {
  const words = ascii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > width) {
      if (current) lines.push(current);
      current = "";
      for (let i = 0; i < word.length; i += width) current = word.slice(i, i + width);
    } else if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

class EscPos {
  private bytes: number[] = [];
  private readonly w: number;

  constructor(width: PaperWidth) {
    this.w = width === 80 ? 48 : 32;
  }

  private raw(...vals: number[]) {
    this.bytes.push(...vals);
  }
  private write(text: string) {
    this.bytes.push(...encoder.encode(ascii(text)));
  }
  private line(text = "") {
    this.write(text);
    this.raw(0x0a);
  }
  private align(n: 0 | 1 | 2) {
    this.raw(0x1b, 0x61, n);
  }
  private bold(on: boolean) {
    this.raw(0x1b, 0x45, on ? 1 : 0);
  }
  private size(n: number) {
    this.raw(0x1b, 0x21, n);
  }
  private reset() {
    this.size(0);
    this.bold(false);
    this.align(0);
  }

  init() {
    this.raw(0x1b, 0x40);
    return this;
  }
  feed(n = 1) {
    this.raw(0x1b, 0x64, n);
    return this;
  }
  cut() {
    this.feed(3);
    this.raw(0x1d, 0x56, 0x00); // GS V 0
    return this;
  }
  dashed() {
    this.line("-".repeat(this.w));
    return this;
  }
  center(text: string, opts: { bold?: boolean; big?: boolean } = {}) {
    this.align(1);
    if (opts.bold) this.bold(true);
    if (opts.big) this.size(0x21);
    for (const l of wrap(text, opts.big ? Math.floor(this.w / 2) : this.w)) this.line(l);
    this.reset();
    return this;
  }
  text(text: string, bold = false) {
    if (bold) this.bold(true);
    for (const l of wrap(text, this.w)) this.line(l);
    if (bold) this.bold(false);
    return this;
  }
  field(label: string, value: string) {
    return this.text(`${label}: ${value}`);
  }
  row(left: string, right: string, bold = false) {
    if (bold) this.bold(true);
    if (left.length + right.length + 1 <= this.w) {
      this.line(left + " ".repeat(this.w - left.length - right.length) + right);
    } else {
      for (const l of wrap(left, this.w)) this.line(l);
      this.line(" ".repeat(Math.max(0, this.w - right.length)) + right);
    }
    if (bold) this.bold(false);
    return this;
  }
  build(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

function header(p: EscPos, s: Settings) {
  p.center(s.name, { bold: true, big: true }).center(s.address).center(s.phone).dashed();
}

function buildOrder(p: EscPos, o: Order, s: Settings) {
  if (o.queueNo) p.center(`ANTREAN ${orderLabel(o)}`, { bold: true, big: true });
  p.field("No", `#${String(o.id).padStart(5, "0")}`)
    .field("Waktu", dateTime(o.createdAt))
    .field("Nama", o.customer)
    .dashed();
  for (const i of o.items) {
    p.text(i.name);
    if (i.price > 0) p.row(`  ${i.qty} x ${num(i.price)}`, num(i.qty * i.price));
    else p.text(`${i.qty} pcs`);
  }
  if (o.note) p.text(`Catatan: ${o.note}`);
  p.dashed();
  if (o.discount > 0) {
    p.row("Subtotal", rp(o.subtotal));
    p.row("Diskon", `-${rp(o.discount)}`);
  }
  p.row("TOTAL", rp(o.total), true);
  if (o.paidAt) {
    p.row(o.payment === "Cash" ? "Tunai" : "QRIS", rp(o.received ?? o.total));
    if (o.payment === "Cash") p.row("Kembali", rp((o.received ?? o.total) - o.total));
  } else {
    p.center("BELUM DIBAYAR", { bold: true });
  }
  if (o.status === "BATAL") p.center("*** DIBATALKAN ***", { bold: true });
  if (o.status === "ANTRI") p.center("Mohon tunggu panggilan");
}

function buildConsignment(p: EscPos, c: Consignment, s: Settings) {
  const sold = c.qty - c.returned;
  p.center("NOTA TITIP WARUNG", { bold: true }).dashed();
  p.field("Tanggal", date(c.createdAt))
    .field("Warung", c.shop)
    .field("Produk", c.product)
    .field("Harga", `${rp(c.price)}/pcs`)
    .dashed()
    .row("Jumlah titip", `${c.qty} pcs`)
    .row("Retur / sisa", `${c.returned} pcs`)
    .row("Laku terjual", `${sold} pcs`, true)
    .dashed()
    .row("SETORAN", rp(sold * c.price), true)
    .center(`Status: ${c.status}`);
}

function buildOnline(p: EscPos, o: OnlineOrder) {
  p.row("ORDER ONLINE", o.idOrder, true)
    .field("Waktu", dateTime(o.waktu))
    .field("Nama", o.nama)
    .field("WA", o.wa)
    .field("Ambil", o.pengambilan)
    .field("Bayar", o.pembayaran)
    .dashed();
  for (const line of String(o.pesanan ?? "").split(",")) if (line.trim()) p.text(line.trim());
  if (o.catatan && o.catatan !== "-") p.text(`Catatan: ${o.catatan}`);
  p.dashed().row("TOTAL", rp(o.total), true).center(`Status: ${o.status}`);
}

export function buildReceipt(doc: PrintDoc, settings: Settings, width: PaperWidth) {
  const p = new EscPos(width).init();
  header(p, settings);
  if (doc.kind === "order") buildOrder(p, doc.data, settings);
  if (doc.kind === "consignment") buildConsignment(p, doc.data, settings);
  if (doc.kind === "online") buildOnline(p, doc.data);
  p.dashed().center(settings.footer).cut();
  return p.build();
}

export function buildTestReceipt(settings: Settings, width: PaperWidth) {
  const p = new EscPos(width).init();
  header(p, settings);
  p.center("TES CETAK", { bold: true, big: true })
    .field("Waktu", dateTime(new Date()))
    .field("Lebar kertas", `${width} mm`)
    .dashed()
    .text("Printer Bluetooth siap digunakan.")
    .text("1234567890 ABCDEFGHIJ KLMNOPQRST UVWXYZ")
    .dashed()
    .center(settings.footer)
    .cut();
  return p.build();
}

/* ---------- Koneksi Bluetooth ---------- */

// Kanal yang dipakai hampir semua printer thermal BLE (FFE0/FFE1, FFF0/FFF1, Nordic UART, dsb.)
// Hanya bentuk 128-bit lengkap. Alias 16-bit seperti "ff00" ditolak Chrome
// (Invalid Service name) dan membuat requestDevice gagal sebelum pemilih terbuka.
const SERVICE_UUIDS = [
  "0000ffe0-0000-1000-8000-00805f9b34fa",
  "0000fff0-0000-1000-8000-00805f9b34fa",
  "0000ffc0-0000-1000-8000-00805f9b34fa",
  "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
];
const CHAR_UUIDS = [
  "0000ffe1-0000-1000-8000-00805f9b34fa",
  "0000fff1-0000-1000-8000-00805f9b34fa",
  "0000ffc1-0000-1000-8000-00805f9b34fa",
  "6e400002-b5a3-f393-e0a9-e50e24dcca9e",
  "0000ffe2-0000-1000-8000-00805f9b34fa",
];

/** "0000ffe1-0000-1000-8000-..." menjadi "ffe1" agar cocok walau browser mengembalikan salah satu bentuk. */
function shortUuid(uuid: string) {
  const m = uuid.toLowerCase().match(/^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fa$/);
  return m ? m[1] : uuid.toLowerCase();
}
const shortChar = (uuid: string) => new Set(CHAR_UUIDS.map(shortUuid)).has(shortUuid(uuid));
const CHUNK = 32;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class BluetoothPrinter {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private name = "";
  status: PrinterStatus = typeof navigator !== "undefined" && "bluetooth" in navigator ? "idle" : "unsupported";
  onStatus: ((status: PrinterStatus, name: string) => void) | null = null;

  get supported() {
    return this.status !== "unsupported";
  }
  get deviceName() {
    return this.name;
  }
  get connected() {
    return this.status === "connected" && !!this.characteristic && !!this.device?.gatt?.connected;
  }

  private setStatus(status: PrinterStatus, name = this.name) {
    this.status = status;
    this.name = name;
    this.onStatus?.(status, name);
  }

  private async discover() {
    const device = this.device!;
    const server = await device.gatt!.connect();
    let found: BluetoothRemoteGATTCharacteristic | null = null;
    for (const uuid of SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(uuid);
        const chars = await service.getCharacteristics();
        found =
          chars.find((c) => shortChar(c.uuid) && (c.properties.write || c.properties.writeWithoutResponse)) ??
          chars.find((c) => c.properties.write || c.properties.writeWithoutResponse) ??
          null;
        if (found) break;
      } catch {
        /* coba kanal berikutnya */
      }
    }
    if (!found) {
      await server.disconnect().catch(() => {});
      throw new Error(
        "Printer terhubung, tetapi kanal cetaknya tidak ditemukan. Pastikan printer dalam mode Bluetooth (BLE), bukan Bluetooth klasik, lalu coba lagi.",
      );
    }
    this.characteristic = found;
    this.setStatus("connected", device.name ?? "Printer Bluetooth");
  }

  async connect() {
    if (!this.supported) throw new Error("Browser ini tidak mendukung Bluetooth. Pakai Chrome atau Edge di Android, Windows, atau macOS.");
    if (this.connected) return;
    this.setStatus("connecting");
    try {
      let device: BluetoothDevice;
      try {
        device = await navigator.bluetooth!.requestDevice({ acceptAllDevices: true, optionalServices: SERVICE_UUIDS });
      } catch (e) {
        // Hanya ulangi tanpa daftar layanan bila browser menolak bentuk UUID-nya (TypeError).
        // DOMException (mis. pengguna menutup pemilih) diteruskan apa adanya.
        if (!(e instanceof TypeError)) throw e;
        device = await navigator.bluetooth!.requestDevice({ acceptAllDevices: true });
      }
      this.device = device;
      device.addEventListener("gattserverdisconnected", () => {
        this.characteristic = null;
        this.setStatus("idle", device.name ?? "");
      });
      await this.discover();
    } catch (e) {
      this.device = null;
      this.characteristic = null;
      this.setStatus("idle");
      if (e instanceof DOMException && e.name === "NotFoundError") throw new Error("Pemilihan printer dibatalkan.");
      throw e instanceof Error ? e : new Error("Gagal menghubungkan printer Bluetooth.");
    }
  }

  async disconnect() {
    try {
      this.device?.gatt?.disconnect();
    } catch {}
    this.device = null;
    this.characteristic = null;
    this.setStatus("idle");
  }

  private async ensureReady() {
    if (!this.device) throw new Error("Printer belum terhubung. Hubungkan dulu di tab Toko.");
    if (!this.connected) await this.discover();
  }

  async print(data: Uint8Array) {
    await this.ensureReady();
    const char = this.characteristic!;
    for (let offset = 0; offset < data.length; offset += CHUNK) {
      const end = Math.min(offset + CHUNK, data.length);
      const chunk = new Uint8Array(new ArrayBuffer(end - offset));
      chunk.set(data.subarray(offset, end));
      if (char.properties.writeWithoutResponse) await char.writeValueWithoutResponse(chunk);
      else await char.writeValue(chunk);
      await sleep(10);
    }
  }

  async printReceipt(doc: PrintDoc, settings: Settings, width: PaperWidth) {
    await this.print(buildReceipt(doc, settings, width));
  }

  async printTest(settings: Settings, width: PaperWidth) {
    await this.print(buildTestReceipt(settings, width));
  }
}

export const printer = new BluetoothPrinter();
