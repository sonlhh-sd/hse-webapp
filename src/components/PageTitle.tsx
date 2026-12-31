import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageTitle({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}><Icon size={22} /> {title}</div>
      <div className="page-desc">{children}</div>
    </>
  );
}
