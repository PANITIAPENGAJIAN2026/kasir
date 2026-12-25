export type OrderItem = { productId: number | null; name: string; price: number; qty: number };

export type Product = { id: number; name: string; price: number; category: string; image: string | null };

export type Settings = {
  name: string;
  address: string;
  phone: string;
  footer: string;
  qrisImage: string | null;
};

export type PaymentMethod = "Cash" | "QRIS" | "E-Wallet";

export type Order = {
  id: number;
  channel: string;
  queueNo: number | null;
  customer: string;
  note: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  payment: string | null;
  received: number | null;
  status: "ANTRI" | "SELESAI" | "BATAL";
  createdAt: string;
  paidAt: string | null;
};

export type Consignment = {
  id: number;
  shop: string;
  wa: string;
  product: string;
  price: number;
  qty: number;
  returned: number;
  status: "AKTIF" | "LUNAS";
  createdAt: string;
  settledAt: string | null;
};

export type OnlineOrder = {
  waktu: string;
  idOrder: string;
  nama: string;
  wa: string;
  pengambilan: string;
  pembayaran: string;
  pesanan: string;
  total: number;
  catatan: string;
  status: string;
};

export type Report = {
  revenue: number;
  count: number;
  settled: number;
  payments: { name: string; total: number }[];
  series: { label: string; total: number }[];
  top: { name: string; qty: number }[];
  orders: Order[];
};

export type User = { id: number; name: string; role: "owner" | "cashier" };

export type Shift = {
  id: number;
  openedBy: number;
  openedAt: string;
  openingCash: number;
  status: "open" | "closed";
  closedBy: number | null;
  closedAt: string | null;
  countedCash: number | null;
  note: string;
  cashSales?: number;
  otherSales?: number;
  totalSales?: number;
  expensesTotal?: number;
  expectedCash?: number;
  difference?: number | null;
};

export type Expense = {
  id: number;
  shiftId: number | null;
  amount: number;
  note: string;
  category: string;
  createdAt: string;
};

export type StockItem = { id: number; name: string; unit: string; qty: number; minQty: number; low: boolean };

export type ProductRecipe = { id: number; productId: number; stockItemId: number; stockName: string; unit: string; qtyPer: number };

export type StockOverview = { items: StockItem[]; recipes: ProductRecipe[] };
