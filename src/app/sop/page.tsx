import type { Metadata } from "next";
import { SopPage } from "@/components/sop/SopPage";

export const metadata: Metadata = { title: "SOP" };

export default function Page() {
  return <SopPage />;
}
