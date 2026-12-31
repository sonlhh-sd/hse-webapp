import type { Metadata } from "next";
import { HealthCheckPage } from "@/components/kham-suc-khoe/HealthCheckPage";

export const metadata: Metadata = { title: "Khám sức khoẻ nghề nghiệp" };

export default function Page() {
  return <HealthCheckPage />;
}
