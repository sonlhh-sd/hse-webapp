"use client";

import { ArrowLeft, KeyRound, Lock, LogOut, Settings, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ADMIN_HREF } from "@/lib/menu";
import { ROLE_COLOR, ROLE_LABEL } from "@/lib/profile";
import { supabase } from "@/lib/supabase";
import { ChangePasswordModal, ProfileModal } from "./AccountModals";
import { useAuth } from "./AuthProvider";
import styles from "./Shell.module.css";

const LOGO = <img src="/assets/vsp-logo-mark.png" alt="Vietsovpetro" />;

export function Shell({ home = false, children }: { home?: boolean; children: ReactNode }) {
  return (
    <div className="main">
      <header className="topbar">
        {home ? (
          <Link href="/" className="tb-brand">
            <span className="tb-logo">{LOGO}</span>
            <span className="tb-brand-t">
              <b>Quản lý HSE</b>
              <i>XN Dịch vụ Cảng &amp; Cung ứng VTTB</i>
            </span>
          </Link>
        ) : (
          <>
            <Link href="/" className="tb-logo" title="Trang chủ">{LOGO}</Link>
            <Link href="/" className="tb-back" aria-label="Trang chủ">
              <ArrowLeft size={16} /><span>Trang chủ</span>
            </Link>
            <div className={styles.org}>
              <small>Liên doanh Việt - Nga Vietsovpetro</small>
              <b>Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị</b>
            </div>
          </>
        )}
        <div className="spacer" />
        <Account />
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

function Account() {
  const { user, loading, openLogin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"profile" | "password" | null>(null);
  const [pending, setPending] = useState(0);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (!isAdmin) return;
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("pendingApproval", true)
      .eq("active", false)
      .then(({ count }) => setPending(count ?? 0));
  }, [isAdmin]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuOpen]);

  if (loading) return null;
  if (!user) {
    return (
      <div className="user-box">
        <span className="pn-viewer">Chế độ xem</span>
        <button className="pn-login" title="Đăng nhập để thao tác và nhập liệu" onClick={openLogin}>
          <Lock size={14} /><span>Đăng nhập</span>
        </button>
      </div>
    );
  }

  return (
    <div className="user-box" style={{ position: "relative" }}>
      {isAdmin && (
        <a href={ADMIN_HREF} className="tb-gear" title="Quản trị hệ thống" aria-label="Quản trị hệ thống">
          <Settings size={19} />
          {pending > 0 && <span className="tb-gear-badge">{pending}</span>}
        </a>
      )}
      <button className="pn-user" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
        <User size={15} />
        <span className={styles.wide}>{user.fullname || user.username}</span>
        <span className="pn-chip" style={{ background: ROLE_COLOR[user.role] }}>{ROLE_LABEL[user.role]}</span>
      </button>
      <button className="pn-logout" aria-label="Đăng xuất" onClick={() => void logout()}>
        <LogOut size={15} /><span className={styles.wide}>Đăng xuất</span>
      </button>
      {menuOpen && (
        <div className={styles.menu}>
          <div className={styles.menuHead}>
            <b>{user.fullname || user.username}</b>
            <span>{user.username} · {ROLE_LABEL[user.role]}</span>
          </div>
          <button onClick={() => setDialog("profile")}><User size={15} /> Chỉnh sửa hồ sơ cá nhân</button>
          <button onClick={() => setDialog("password")}><KeyRound size={15} /> Đổi mật khẩu</button>
        </div>
      )}
      {dialog === "profile" && <ProfileModal user={user} onClose={() => setDialog(null)} />}
      {dialog === "password" && <ChangePasswordModal user={user} onClose={() => setDialog(null)} />}
    </div>
  );
}
