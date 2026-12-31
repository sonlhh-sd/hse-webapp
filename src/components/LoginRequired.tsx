"use client";

import { Lock } from "lucide-react";
import { useAuth } from "./AuthProvider";

/** Hiện thay cho nội dung khi khách mở trang nội bộ. Dữ liệu bị chặn thật bằng RLS. */
export function LoginRequired({ children }: { children: string }) {
  const { openLogin } = useAuth();
  return (
    <div className="card" style={{ maxWidth: 460, margin: "40px auto", padding: "32px 24px", textAlign: "center" }}>
      <Lock size={34} color="var(--brand)" />
      <h3 style={{ margin: "12px 0 6px" }}>Yêu cầu đăng nhập</h3>
      <p className="muted">{children}</p>
      <button className="btn" style={{ marginTop: 18 }} onClick={openLogin}>Đăng nhập ngay</button>
    </div>
  );
}
