import AppLoader from "@/components/app-loader";
import { hasDatabase } from "@/db";
import { getProducts, getSettings } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // Tanpa DATABASE_URL, aplikasi berjalan seperti versi lama: data disimpan di perangkat.
  if (!hasDatabase()) return <AppLoader mode="local" />;
  const settings = await getSettings();
  return <AppLoader mode="server" settings={settings} products={await getProducts()} />;
}
