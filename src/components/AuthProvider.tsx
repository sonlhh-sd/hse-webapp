"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { setLegacyUser } from "@/lib/legacy-cache";
import { fetchProfile, type Profile } from "@/lib/profile";
import { emailOf, errorMessage, supabase } from "@/lib/supabase";
import { LoginModal } from "./LoginModal";
import { RecoveryModal } from "./AccountModals";

interface AuthValue {
  user: Profile | null;
  /** true cho tới khi biết chắc đã đăng nhập hay chưa */
  loading: boolean;
  openLogin: () => void;
  /** Ném Error kèm thông báo tiếng Việt nếu không đăng nhập được */
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth phải nằm trong AuthProvider");
  return v;
}

function loginError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("credentials")) return "Sai tài khoản hoặc mật khẩu.";
  if (m.includes("email not confirmed")) return "Tài khoản chưa được kích hoạt. Liên hệ Admin.";
  return message || "Đăng nhập thất bại.";
}

/** Chỉ nhận tên trang cùng thư mục, tránh bị lợi dụng để chuyển hướng ra ngoài. */
function nextPage(): string | null {
  const raw = new URLSearchParams(location.search).get("next") ?? "";
  return /^[A-Za-z0-9_-]+(\.html)?$/.test(raw) ? `/${raw}` : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const [recovering, setRecovering] = useState(false);

  const apply = useCallback((p: Profile | null) => {
    setLegacyUser(p);
    setUser(p);
  }, []);

  const reload = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      apply(null);
      return;
    }
    const p = await fetchProfile(data.session.user.id);
    if (p && !p.active) {
      await supabase.auth.signOut();
      apply(null);
      return;
    }
    apply(p);
  }, [apply]);

  useEffect(() => {
    const refresh = () =>
      reload()
        .catch((e) => console.warn("[auth] Không tải được hồ sơ:", errorMessage(e)))
        .finally(() => setLoading(false));

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      // Không gọi Supabase trực tiếp trong callback này: thư viện đang giữ khoá phiên.
      if (event === "INITIAL_SESSION" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setTimeout(refresh, 0);
      }
    });
    if (new URLSearchParams(location.search).get("login") === "1") setLoginOpen(true);
    return () => data.subscription.unsubscribe();
  }, [reload]);

  const login = useCallback(
    async (username: string, password: string) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email: emailOf(username), password });
      if (error) throw new Error(loginError(error.message));
      const p = await fetchProfile(data.user.id);
      if (!p || !p.active) {
        await supabase.auth.signOut();
        apply(null);
        throw new Error(
          !p
            ? "Không tải được hồ sơ tài khoản."
            : p.pendingApproval
              ? "Tài khoản đang chờ Admin phê duyệt. Vui lòng liên hệ quản trị viên."
              : "Tài khoản đã bị khoá. Liên hệ Admin để mở khoá.",
        );
      }
      apply(p);
      if (nextPage()) return; // effect bên dưới chuyển trang
      if (location.search) history.replaceState(null, "", location.pathname);
      setLoginOpen(false);
    },
    [apply],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    apply(null);
  }, [apply]);

  // Đã đăng nhập sẵn mà bị trang cũ đưa về đây (mất hse_session) → quay lại trang đó
  useEffect(() => {
    const next = user && nextPage();
    if (next && localStorage.getItem("hse_session")) location.replace(next);
  }, [user]);

  const openLogin = useCallback(() => setLoginOpen(true), []);

  const value = useMemo(
    () => ({ user, loading, openLogin, login, logout, reload }),
    [user, loading, openLogin, login, logout, reload],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {loginOpen && !user && <LoginModal onClose={() => setLoginOpen(false)} />}
      {recovering && <RecoveryModal onClose={() => setRecovering(false)} />}
    </AuthContext.Provider>
  );
}
