/** Danh mục phòng/ban/đơn vị dùng chung (bảng DonVi, Admin sửa ở Quản trị hệ thống). */
import { toArray } from "./profile";
import { supabase } from "./supabase";

export interface UnitRow {
  ma: string;
  ten: string;
  ten_cu: unknown;
  sort: number | null;
  active: boolean | null;
  pages: unknown;
}

/** So khớp tên: bỏ hoa/thường, gộp khoảng trắng, quy mọi gạch ngang về "-". */
function norm(s: unknown): string {
  return String(s ?? "").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
}

export interface UnitNames {
  /** Khoá so sánh: mã, tên hiện tại và tên cũ của một đơn vị đều ra cùng một khoá */
  key: (name: unknown) => string;
  /** Tên hiện tại của một giá trị đã lưu; không có trong danh mục thì giữ nguyên */
  label: (name: string) => string;
}

export function unitNames(units: UnitRow[]): UnitNames {
  const current = new Map<string, string>();
  for (const u of units) for (const old of toArray(u.ten_cu)) current.set(norm(old), u.ten);
  for (const u of units) {
    current.set(norm(u.ma), u.ten);
    current.set(norm(u.ten), u.ten);
  }
  return {
    key: (name) => norm(current.get(norm(name)) ?? name),
    label: (name) => current.get(norm(name)) ?? name,
  };
}

/** Tên các đơn vị đang dùng được gán cho một trang, đúng thứ tự trong danh mục. */
export function unitsOfPage(units: UnitRow[], page: string): string[] {
  return units
    .filter((u) => u.active !== false && toArray(u.pages).includes(page))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.ten.localeCompare(b.ten, "vi"))
    .map((u) => u.ten);
}

export async function fetchUnits(): Promise<UnitRow[]> {
  const { data, error } = await supabase.from("DonVi").select("ma,ten,ten_cu,sort,active,pages");
  if (error) throw error;
  return data as UnitRow[];
}

/** Admin có cho trang này nhập tên đơn vị ngoài danh mục ("Khác") không. */
export async function fetchAllowOther(page: string): Promise<boolean> {
  const { data, error } = await supabase.from("TraCuuATVSLD").select("value").eq("key", "donvi_cauhinh").maybeSingle();
  if (error) throw error;
  try {
    const value: unknown = typeof data?.value === "string" ? JSON.parse(data.value) : data?.value;
    return !!(value as { other?: Record<string, boolean> } | null)?.other?.[page];
  } catch {
    return false;
  }
}
