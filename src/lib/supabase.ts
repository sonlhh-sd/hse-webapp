import { createClient } from "@supabase/supabase-js";

// Publishable key được phép công khai; quyền truy cập do RLS trên Supabase quyết định.
// Các trang cũ trong public/ dùng cùng thông tin này tại public/assets/supabase-config.js.
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://wvohlxxeatwirbusbtnj.supabase.co";
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  "sb_publishable_eCNPCoifzbMRnRTyHBtI1Q_f8yMQb8k";

const EMAIL_DOMAIN = "vietsov.com.vn";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Trùng khoá với các trang cũ để đăng nhập một lần dùng cho cả hai phần.
    storageKey: "hse_sb_auth",
    detectSessionInUrl: true,
    flowType: "pkce",
  },
});

/** "sonlhh.sd" → "sonlhh.sd@vietsov.com.vn"; email đầy đủ thì giữ nguyên. */
export function emailOf(username: string): string {
  const s = username.trim().toLowerCase();
  return !s || s.includes("@") ? s : `${s}@${EMAIL_DOMAIN}`;
}

/** Lệnh sửa/xoá chạy xong nhưng không trúng dòng nào: đã bị xoá, hoặc RLS chặn. */
export const ROW_GONE =
  "Mục này không còn trên hệ thống, hoặc tài khoản của bạn không có quyền. Hãy tải lại trang.";

/** Lấy dữ liệu của một truy vấn, ném lỗi nếu truy vấn hỏng. */
export function unwrap<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String(e.message);
  return String(e);
}
