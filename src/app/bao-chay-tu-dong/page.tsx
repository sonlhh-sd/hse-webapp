import type { Metadata } from "next";
import { FirePage } from "@/components/bao-chay/FirePage";

export const metadata: Metadata = { title: "Báo cáo hệ thống báo cháy tự động" };

export default function Page() {
  return <FirePage />;
}
