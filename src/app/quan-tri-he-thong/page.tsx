import type { Metadata } from "next";
import { AdminPage } from "@/components/quan-tri/AdminPage";

export const metadata: Metadata = { title: "Quản trị hệ thống" };

export default function Page() {
  return <AdminPage />;
}
