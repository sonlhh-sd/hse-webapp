import type { Metadata } from "next";
import { InspectionPage } from "@/components/kiem-tra/InspectionPage";

export const metadata: Metadata = { title: "Kiểm tra các cấp" };

export default function Page() {
  return <InspectionPage />;
}
