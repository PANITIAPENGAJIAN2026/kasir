import { date, dateTime, num, orderLabel, rp } from "@/lib/format";
import type { Consignment, OnlineOrder, Order, Settings } from "@/lib/types";

export type ReceiptDoc =
  | { kind: "order"; data: Order }
  | { kind: "consignment"; data: Consignment }
  | { kind: "online"; data: OnlineOrder };

const Row = ({ a, b, bold }: { a: string; b: string; bold?: boolean }) => (
  <div className="row" style={{ fontWeight: bold ? 700 : 400 }}>
    <span>{a}</span>
    <span>{b}</span>
  </div>
);
const center = { textAlign: "center", fontWeight: 700 } as const;

function OrderBody({ o }: { o: Order }) {
  return (
    <>
      {o.queueNo && <div style={{ ...center, fontSize: 18 }}>ANTREAN {orderLabel(o)}</div>}
      <div>No    : #{String(o.id).padStart(5, "0")}</div>
      <div>Waktu : {dateTime(o.createdAt)}</div>
      <div>Nama  : {o.customer}</div>
      <hr />
      {o.items.map((i, n) => (
        <div key={n}>
          <div>{i.name}</div>
          {i.price > 0 ? <Row a={`  ${i.qty} x ${num(i.price)}`} b={num(i.qty * i.price)} /> : <div>{i.qty} pcs</div>}
        </div>
      ))}
      {o.note && <div>Catatan: {o.note}</div>}
      <hr />
      {o.discount > 0 && (
        <>
          <Row a="Subtotal" b={rp(o.subtotal)} />
          <Row a="Diskon" b={`-${rp(o.discount)}`} />
        </>
      )}
      <Row a="TOTAL" b={rp(o.total)} bold />
      {o.paidAt ? (
        <>
          <Row a={o.payment === "Cash" ? "Tunai" : "QRIS"} b={rp(o.received ?? o.total)} />
          {o.payment === "Cash" && <Row a="Kembali" b={rp((o.received ?? o.total) - o.total)} />}
        </>
      ) : (
        <div style={center}>BELUM DIBAYAR</div>
      )}
      {o.status === "BATAL" && <div style={center}>*** DIBATALKAN ***</div>}
      {o.status === "ANTRI" && <div style={{ textAlign: "center" }}>Mohon tunggu panggilan</div>}
    </>
  );
}

function ConsignmentBody({ c }: { c: Consignment }) {
  const sold = c.qty - c.returned;
  return (
    <>
      <div style={center}>NOTA TITIP WARUNG</div>
      <hr />
      <div>Tanggal: {date(c.createdAt)}</div>
      <div>Warung : {c.shop}</div>
      <div>Produk : {c.product}</div>
      <div>Harga  : {rp(c.price)}/pcs</div>
      <hr />
      <Row a="Jumlah titip" b={`${c.qty} pcs`} />
      <Row a="Retur / sisa" b={`${c.returned} pcs`} />
      <Row a="Laku terjual" b={`${sold} pcs`} bold />
      <hr />
      <Row a="SETORAN" b={rp(sold * c.price)} bold />
      <div style={{ textAlign: "center" }}>Status: {c.status}</div>
    </>
  );
}

function OnlineBody({ o }: { o: OnlineOrder }) {
  return (
    <>
      <Row a="ORDER ONLINE" b={o.idOrder} bold />
      <div>Waktu: {dateTime(o.waktu)}</div>
      <div>Nama : {o.nama}</div>
      <div>WA   : {o.wa}</div>
      <div>Ambil: {o.pengambilan}</div>
      <div>Bayar: {o.pembayaran}</div>
      <hr />
      {String(o.pesanan ?? "")
        .split(",")
        .map((line, i) => (
          <div key={i}>{line.trim()}</div>
        ))}
      {o.catatan && o.catatan !== "-" && <div>Catatan: {o.catatan}</div>}
      <hr />
      <Row a="TOTAL" b={rp(o.total)} bold />
      <div style={{ textAlign: "center" }}>Status: {o.status}</div>
    </>
  );
}

export function Receipt({ doc, settings }: { doc: ReceiptDoc; settings: Settings }) {
  return (
    <>
      <div style={{ ...center, fontSize: 14 }}>{settings.name}</div>
      <div style={{ textAlign: "center" }}>{settings.address}</div>
      <div style={{ textAlign: "center" }}>{settings.phone}</div>
      <hr />
      {doc.kind === "order" && <OrderBody o={doc.data} />}
      {doc.kind === "consignment" && <ConsignmentBody c={doc.data} />}
      {doc.kind === "online" && <OnlineBody o={doc.data} />}
      <hr />
      <div style={{ textAlign: "center" }}>{settings.footer}</div>
    </>
  );
}

export function receiptText(o: Order, s: Settings) {
  return [
    `*${s.name}*`,
    `${o.queueNo ? `Antrean ${orderLabel(o)}` : `Nota ${orderLabel(o)}`} · ${dateTime(o.createdAt)}`,
    "",
    ...o.items.map((i) => `${i.name} x${i.qty} = ${rp(i.qty * i.price)}`),
    "",
    ...(o.discount ? [`Diskon: -${rp(o.discount)}`] : []),
    `*Total: ${rp(o.total)}*`,
    o.paidAt ? `Dibayar: ${o.payment === "Cash" ? "Tunai" : "QRIS"}` : "Belum dibayar",
    s.footer,
  ].join("\n");
}
