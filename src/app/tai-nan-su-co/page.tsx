import type { Metadata } from "next";
import { IncidentPage } from "@/components/tai-nan/IncidentPage";

export const metadata: Metadata = { title: "Tai nạn - Sự cố" };

export default function Page() {
  return <IncidentPage />;
}
