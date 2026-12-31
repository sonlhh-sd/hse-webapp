import type { Metadata } from "next";
import { ContractorPage } from "@/components/nha-thau/ContractorPage";

export const metadata: Metadata = { title: "Quản lý nhà thầu" };

export default function Page() {
  return <ContractorPage />;
}
