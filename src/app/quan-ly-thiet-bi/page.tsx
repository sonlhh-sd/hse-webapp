import type { Metadata } from "next";
import { EquipmentPage } from "@/components/thiet-bi/EquipmentPage";

export const metadata: Metadata = { title: "Quản lý thiết bị" };

export default function Page() {
  return <EquipmentPage />;
}
