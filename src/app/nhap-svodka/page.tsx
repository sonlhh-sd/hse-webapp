import type { Metadata } from "next";
import { SvodkaPage } from "@/components/svodka/SvodkaPage";

export const metadata: Metadata = { title: "Nhập thông tin an toàn trên Svodka" };

export default function Page() {
  return <SvodkaPage />;
}
