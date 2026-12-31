/**
 * Các trang cũ trong public/ đọc người dùng và một số dữ liệu từ localStorage.
 * Phần React ghi lại đúng các khoá đó để hai phần chạy cùng nhau.
 * Xoá file này khi không còn trang cũ nào.
 */
import type { PlanRow } from "./kpi";
import type { Profile } from "./profile";

const K_USERS = "hse_users";
const K_SESSION = "hse_session";

/**
 * Thông tin cá nhân các trang cũ lưu lại trong máy. Xoá khi không còn đăng nhập để
 * người dùng chung máy không đọc được; trang cũ luôn tải lại đủ từ máy chủ khi mở.
 */
const PERSONAL_KEYS = [
  "hse_tnsc_su_kien", "hl_nhansu", "nhanvien", "tonkho-lichsu",
  "bhld_nhanvien", "bhld_phieu_requests", "bhld_pending_changes", "bhld_notifications", "bhld_lich_su_nhap_xuat",
];

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn("[cache] Không ghi được", key, e);
  }
}

export function setLegacyUser(profile: Profile | null): void {
  if (!profile) {
    for (const key of [K_SESSION, ...PERSONAL_KEYS]) localStorage.removeItem(key);
    return;
  }
  const name = profile.username.trim().toLowerCase();
  const cached = read<Array<Partial<Profile>>>(K_USERS, []);
  const others = (Array.isArray(cached) ? cached : []).filter(
    (x) => x && x.id !== profile.id && String(x.username ?? "").trim().toLowerCase() !== name,
  );
  writeCache(K_USERS, [...others, profile]);
  writeCache(K_SESSION, profile.username);
}

/** Danh sách công việc theo trang, dùng cho khối "Kế hoạch tháng này" ở các trang cũ. */
export function writePlanLinks(once: PlanRow[], recurring: PlanRow[], statusOf: (r: PlanRow) => string): void {
  const links: Record<string, unknown[]> = {};
  const add = (row: PlanRow, entry: unknown) => {
    const pages = Array.isArray(row.pages) && row.pages.length ? row.pages : ["ke-hoach"];
    for (const slug of pages) (links[slug] ??= []).push(entry);
  };
  for (const r of once) {
    add(r, {
      id: r.id, type: "oncetime", name: r.name, start: r.start, end: r.end, status: statusOf(r),
      completionDate: r.completionDate || "", completionReport: r.completionReport || "",
      chuTri: r.chuTri, phoiHop: r.phoiHop, coSo: r.coSo, ghiChu: r.ghiChu,
    });
  }
  for (const r of recurring) {
    add(r, {
      id: r.id, type: "recurring", name: r.name, allMonths: r.allMonths, months: r.months || [],
      execDay: r.execDay, lastDay: r.lastDay,
      chuTri: r.chuTri, phoiHop: r.phoiHop, coSo: r.coSo, ghiChu: r.ghiChu,
    });
  }
  writeCache("hse_ke_hoach_links", links);
}
