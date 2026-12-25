import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { OrderItem } from "@/lib/types";

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  phone: text("phone").notNull(),
  footer: text("footer").notNull(),
  qrisImage: text("qris_image"),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  price: integer("price").notNull(),
  category: text("category").notNull(),
  image: text("image"),
  active: boolean("active").notNull().default(true),
});

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    // Kunci idempotensi: permintaan yang terkirim ulang tidak membuat transaksi ganda.
    ref: text("ref").notNull().unique(),
    channel: text("channel").notNull().default("kasir"),
    queueNo: integer("queue_no"),
    customer: text("customer").notNull(),
    note: text("note").notNull().default(""),
    items: jsonb("items").$type<OrderItem[]>().notNull(),
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull().default(0),
    total: integer("total").notNull(),
    payment: text("payment"),
    received: integer("received"),
    status: text("status").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    paidAt: ts("paid_at"),
    // "Bersihkan selesai": disembunyikan dari layar antrean, tetap dihitung di laporan.
    cleared: boolean("cleared").notNull().default(false),
  },
  (t) => [index("orders_created_idx").on(t.createdAt), index("orders_paid_idx").on(t.paidAt)],
);

export const consignments = pgTable("consignments", {
  id: serial("id").primaryKey(),
  shop: text("shop").notNull(),
  wa: text("wa").notNull().default(""),
  product: text("product").notNull(),
  price: integer("price").notNull(),
  qty: integer("qty").notNull(),
  returned: integer("returned").notNull().default(0),
  status: text("status").notNull().default("AKTIF"),
  createdAt: ts("created_at").notNull().defaultNow(),
  settledAt: ts("settled_at"),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(), // "owner" | "cashier"
  pinHash: text("pin_hash").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const shifts = pgTable("shifts", {
  id: serial("id").primaryKey(),
  openedBy: integer("opened_by").notNull(),
  openedAt: ts("opened_at").notNull().defaultNow(),
  openingCash: integer("opening_cash").notNull().default(0),
  status: text("status").notNull().default("open"), // "open" | "closed"
  closedBy: integer("closed_by"),
  closedAt: ts("closed_at"),
  countedCash: integer("counted_cash"),
  note: text("note").notNull().default(""),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  shiftId: integer("shift_id"),
  amount: integer("amount").notNull(),
  note: text("note").notNull(),
  category: text("category").notNull().default("Lainnya"),
  createdBy: integer("created_by"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const stockItems = pgTable("stock_items", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  unit: text("unit").notNull(), // "pcs" | "g" | "ml" | "botol" | "lembar"
  qty: integer("qty").notNull().default(0),
  minQty: integer("min_qty").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const productRecipes = pgTable(
  "product_recipes",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull(),
    stockItemId: integer("stock_item_id").notNull(),
    qtyPer: integer("qty_per").notNull(), // jumlah stok yang dipakai per 1 penjualan
  },
  (t) => [
    index("recipes_product_idx").on(t.productId),
    // unik per produk+bahan
    uniqueIndex("recipes_unique").on(t.productId, t.stockItemId),
  ],
);
