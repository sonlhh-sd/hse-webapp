import type { Metadata } from "next";
import { WastePage } from "@/components/chat-thai/WastePage";

export const metadata: Metadata = { title: "Xử lý chất thải" };

export default function Page() {
  return <WastePage />;
}
