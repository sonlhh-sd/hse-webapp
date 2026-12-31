"use client";

import { useEffect, useState, type FormEvent } from "react";
import { emailOf, errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { ErrorBox, Field, OkBox } from "./Modal";

type View = "login" | "register" | "registered";
const EMPTY = { username: "", fullname: "", danhSo: "", password: "", confirm: "" };

export function LoginModal({ onClose }: { onClose: () => void }) {
  const { login } = useAuth();
  const [view, setView] = useState<View>("login");
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRequired(new URLSearchParams(location.search).get("required") === "1");
  }, []);

  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const run = async (task: () => Promise<void>) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const switchTo = (v: View) => {
    setView(v);
    setError("");
    setNotice("");
    setForm(EMPTY);
  };

  const submitLogin = (e: FormEvent) => {
    e.preventDefault();
    void run(() => login(form.username, form.password));
  };

  const forgot = () => {
    if (!form.username.trim()) {
      setError("Nhập email của bạn vào ô trên rồi bấm “Quên mật khẩu?”.");
      return;
    }
    void run(async () => {
      const email = emailOf(form.username);
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` });
      if (err) throw new Error(`Không gửi được email: ${err.message}`);
      setNotice(`Đã gửi email đặt lại mật khẩu tới ${email}. Vui lòng kiểm tra hộp thư.`);
    });
  };

  const submitRegister = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const username = form.username.trim();
      const fullname = form.fullname.trim();
      if (!username || !fullname || !form.password) throw new Error("Vui lòng điền đầy đủ các trường bắt buộc (*).");
      if (form.password.length < 6) throw new Error("Mật khẩu tối thiểu 6 ký tự.");
      if (form.password !== form.confirm) throw new Error("Mật khẩu xác nhận không khớp.");
      const { error: err } = await supabase.auth.signUp({
        email: emailOf(username),
        password: form.password,
        options: {
          data: {
            username, fullname, danhSo: form.danhSo.trim(),
            role: "viewer", perms: [], capPhatUnits: [], ktUnits: [], active: false, pendingApproval: true,
          },
        },
      });
      if (err) throw new Error(`Đăng ký thất bại: ${err.message}`);
      await supabase.auth.signOut();
      setView("registered");
    });
  };

  return (
    <div className="login-modal-bg open" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="login-popup" role="dialog" aria-modal="true" aria-label="Đăng nhập">
        <div className="login-popup-h">
          <button type="button" className="x" aria-label="Đóng" onClick={onClose}>×</button>
          <img className="login-popup-logo" src="/assets/vsp-logo-full.png" alt="Vietsovpetro — Giữ lửa cho Tương lai" />
          <div className="login-popup-app">Quản lý HSE</div>
          <div className="login-popup-org">
            Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị<br />Liên doanh Việt - Nga Vietsovpetro
          </div>
        </div>
        <div className="login-popup-b" style={{ maxHeight: "calc(100vh - 290px)", overflowY: "auto" }}>
          <ErrorBox>{error}</ErrorBox>
          <OkBox>{notice}</OkBox>

          {view === "login" && (
            <>
              {required && <p className="muted" style={{ marginBottom: 14 }}>Trang bạn vừa mở có thông tin nội bộ, cần đăng nhập để xem.</p>}
              <form onSubmit={submitLogin}>
                <Field label="Email" value={form.username} onChange={set("username")} placeholder="VD: sonlhh.sd" autoComplete="username" autoFocus />
                <Field label="Mật khẩu" type="password" value={form.password} onChange={set("password")} placeholder="Nhập mật khẩu" autoComplete="current-password" />
                <button className="btn btn-block" disabled={busy}>{busy ? "Đang kiểm tra..." : "Đăng nhập"}</button>
              </form>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
                <LinkButton onClick={() => switchTo("register")}>Đăng ký tài khoản</LinkButton>
                <LinkButton onClick={forgot}>Quên mật khẩu?</LinkButton>
              </div>
            </>
          )}

          {view === "register" && (
            <form onSubmit={submitRegister}>
              <Field label="Email *" value={form.username} onChange={set("username")} placeholder="VD: sonlhh.sd" autoComplete="username" autoFocus />
              <Field label="Họ và tên *" value={form.fullname} onChange={set("fullname")} placeholder="Nguyễn Văn A" autoComplete="name" />
              <Field label="Danh số" value={form.danhSo} onChange={set("danhSo")} placeholder="VD: 21398" />
              <Field label="Mật khẩu *" type="password" value={form.password} onChange={set("password")} placeholder="Tối thiểu 6 ký tự" autoComplete="new-password" />
              <Field label="Xác nhận mật khẩu *" type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" />
              <p className="muted" style={{ marginBottom: 14 }}>Tài khoản mới cần Admin phê duyệt trước khi sử dụng.</p>
              <button className="btn btn-block" disabled={busy}>{busy ? "Đang gửi..." : "Gửi đăng ký"}</button>
              <div style={{ marginTop: 12 }}>
                <LinkButton onClick={() => switchTo("login")}>← Quay lại đăng nhập</LinkButton>
              </div>
            </form>
          )}

          {view === "registered" && (
            <>
              <OkBox>Đã gửi đăng ký cho tài khoản {form.username}. Vui lòng chờ Admin phê duyệt.</OkBox>
              <button type="button" className="btn btn-block" onClick={onClose}>Đóng</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LinkButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 600, color: "var(--brand)" }}
    >
      {children}
    </button>
  );
}
