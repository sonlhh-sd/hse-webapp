import type { Metadata } from "next";
import { PlanPage } from "@/components/ke-hoach/PlanPage";

export const metadata: Metadata = { title: "Kế hoạch" };

export default function Page() {
  return <PlanPage />;
}
