import { MENU, type MenuItem } from "@/lib/menu";
import type { Profile } from "@/lib/profile";
import { ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import type { UnitNames, UnitRow } from "@/lib/units";

/** Đầy đủ các cột của danh mục đơn vị */
export interface Unit extends UnitRow {
  ten_cu: string[];
  pages: string[];
  nhom: string;
  /** Đơn vị hệ thống: trang Cấp phát BHLĐ nhận diện theo tên nên không được đổi tên, ngừng, xoá */
  he_thong: boolean;
  /** Cách nói gộp như "Tất cả các ĐVSX", không phải một đơn vị */
  muc_gop: boolean;
  icon: string | null;
  ghi_chu: string | null;
}

export const GROUPS: Record<string, string> = {
  phong_ban: "Phòng / Ban", don_vi_sx: "Đơn vị sản xuất", doan_the: "Đoàn thể", he_thong: "Đơn vị hệ thống", muc_gop: "Mục gộp",
};

/** Các trang có danh sách chọn đơn vị */
export const UNIT_PAGES: Record<string, string> = {
  "ke-hoach": "Kế hoạch",
  "kiem-tra-cac-cap": "Kiểm tra các cấp",
  "huan-luyen-dao-tao": "Huấn luyện",
  "cap-phat-bhld": "Cấp phát BHLĐ",
  "binh-ap-luc": "Bình áp lực",
  "thiet-bi-nang": "Thiết bị nâng",
  "tap-the-xuat-sac": "Tập thể xuất sắc",
};

export interface Scope {
  slug: string;
  /** Cột trong hồ sơ người dùng lưu tên các đơn vị được giao */
  field: "ktUnits" | "capPhatUnits";
  short: string;
  hint: string;
}

/** Trang phân quyền theo từng đơn vị */
export const SCOPES: Scope[] = [
  { slug: "kiem-tra-cac-cap", field: "ktUnits", short: "Kiểm tra", hint: "Được nhập kiểm tra cấp 1, cấp 2 cho đơn vị" },
  { slug: "cap-phat-bhld", field: "capPhatUnits", short: "BHLĐ", hint: "Được lập phiếu cấp phát BHLĐ cho đơn vị" },
];

/** Trang cấp quyền sửa cho User được; các trang còn lại chỉ Admin sửa */
export const GRANTABLE: MenuItem[] = MENU.filter((m) => !m.adminEditOnly && !["tra-cuu-atvsld", "nhap-svodka"].includes(m.slug));
/** Quyền gợi ý khi duyệt tài khoản tự đăng ký */
export const SUGGESTED = GRANTABLE.map((m) => m.slug).filter((s) => s !== "tai-nan-su-co");

export const isPending = (u: Profile) => u.pendingApproval && !u.active;
export const grantedPages = (u: Profile) => GRANTABLE.filter((m) => u.perms.includes(m.slug));

export type ProfilePatch = Partial<Pick<Profile, "fullname" | "danhSo" | "role" | "perms" | "capPhatUnits" | "ktUnits" | "active" | "pendingApproval">>;

export async function saveProfile(id: string, patch: ProfilePatch): Promise<void> {
  const saved = unwrap(await supabase.from("profiles").update({ ...patch, updated: new Date().toISOString() }).eq("id", id).select("id"));
  if (!saved.length) throw new Error(ROW_GONE);
}

/** Gọi hàm máy chủ quản lý tài khoản đăng nhập (chỉ Admin gọi được). */
export async function callAdmin(body: Record<string, unknown>): Promise<{ id?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  if (error) {
    const response = (error as { context?: unknown }).context;
    const detail: unknown = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error((detail as { error?: string } | null)?.error ?? error.message);
  }
  if (!data?.ok) throw new Error(data?.error ?? "máy chủ không trả lời");
  return data;
}

/** Các cột đang lưu tên đơn vị trong toàn hệ thống */
interface UseTarget {
  table: string;
  column: string;
  label: string;
  /** Lưu mã đơn vị thay vì tên: không cần đổi khi đổi tên */
  byCode?: boolean;
  /** Tên nằm cả trong khoá chính nên không đổi hàng loạt được */
  inKey?: boolean;
}

const USE_TARGETS: UseTarget[] = [
  { table: "KeHoach", column: "chuTri", label: "Kế hoạch, đơn vị chủ trì" },
  { table: "KeHoach", column: "phoiHop", label: "Kế hoạch, đơn vị phối hợp" },
  { table: "KiemTraCacCap_12", column: "donVi", label: "Kiểm tra cấp 1, cấp 2" },
  { table: "HuanLuyen-DaoTao_NhanSu", column: "unit", label: "Huấn luyện - Đào tạo" },
  { table: "TapTheXuatSac", column: "donVi", label: "Tập thể xuất sắc" },
  { table: "profiles", column: "capPhatUnits", label: "Phân quyền cấp phát BHLĐ" },
  { table: "profiles", column: "ktUnits", label: "Phân quyền kiểm tra các cấp" },
  { table: "ThietBi_BinhApLuc", column: "section", label: "Bình áp lực", byCode: true },
  { table: "ThietBi_ThietBiNang", column: "section", label: "Thiết bị nâng", byCode: true },
  { table: "CapPhatBHLD_NhanVien", column: "boPhan", label: "Cấp phát BHLĐ, nhân viên" },
  { table: "CapPhatBHLD_NhomNhanVien", column: "donVi", label: "Cấp phát BHLĐ, nhóm nội bộ" },
  { table: "CapPhatBHLD_PhieuYeuCau", column: "donVi", label: "Cấp phát BHLĐ, phiếu yêu cầu" },
  { table: "CapPhatBHLD_ChoDuyet", column: "donVi", label: "Cấp phát BHLĐ, thay đổi chờ duyệt" },
  { table: "CapPhatBHLD_TienTrinh", column: "donVi", label: "Cấp phát BHLĐ, tiến trình cấp phát", inKey: true },
];

/** Danh sách lưu dạng mảng, chuỗi JSON của mảng, hoặc một tên */
function listOf(v: unknown): string[] | null {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string" && v.trim().startsWith("[")) {
    try {
      const p: unknown = JSON.parse(v);
      return Array.isArray(p) ? p.map(String) : null;
    } catch {
      return null;
    }
  }
  return null;
}

export interface UnitUse {
  target: UseTarget;
  rows: Array<{ id: string; value: unknown }>;
}

/** Tìm mọi bản ghi đang dùng một đơn vị, kể cả bản ghi còn mang tên cũ. Bảng nào không đọc được thì báo lỗi. */
export async function findUses(unit: Unit, names: UnitNames): Promise<UnitUse[]> {
  const key = names.key(unit.ma);
  const uses = await Promise.all(USE_TARGETS.map(async (target): Promise<UnitUse> => {
    const { data, error } = await supabase.from(target.table).select(`id,${target.column}`);
    if (error) throw new Error(`không đọc được ${target.label}: ${error.message}`);
    const rows = (data as unknown as Array<Record<string, unknown>>).map((r) => ({ id: String(r.id), value: r[target.column] }));
    return { target, rows: rows.filter((r) => (listOf(r.value) ?? [String(r.value ?? "")]).some((v) => v && names.key(v) === key)) };
  }));
  return uses.filter((u) => u.rows.length);
}

/** Những bản ghi chưa mang đúng tên hiện tại của đơn vị */
export function outdated(uses: UnitUse[], unit: Unit, names: UnitNames): UnitUse[] {
  const key = names.key(unit.ma);
  return uses
    .filter((u) => !u.target.byCode && !u.target.inKey)
    .map((u) => ({ ...u, rows: u.rows.filter((r) => (listOf(r.value) ?? [String(r.value)]).some((v) => names.key(v) === key && v !== unit.ten)) }))
    .filter((u) => u.rows.length);
}

/** Đổi các bản ghi cũ sang tên hiện tại; trả về số bản ghi không đổi được. */
export async function applyName(uses: UnitUse[], unit: Unit, names: UnitNames): Promise<number> {
  const key = names.key(unit.ma);
  let failed = 0;
  for (const { target, rows } of uses) {
    for (let i = 0; i < rows.length; i += 20) {
      const results = await Promise.all(rows.slice(i, i + 20).map((r) => {
        const list = listOf(r.value)?.map((v) => (names.key(v) === key ? unit.ten : v));
        const value = !list ? unit.ten : typeof r.value === "string" ? JSON.stringify(list) : list; // giữ nguyên kiểu đang lưu
        return supabase.from(target.table).update({ [target.column]: value }).eq("id", r.id).select("id");
      }));
      failed += results.filter((x) => x.error || !x.data.length).length;
    }
  }
  return failed;
}

/** Mã cố định sinh từ tên khi tạo đơn vị mới */
export function newCode(name: string, units: Unit[]): string {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "dv";
  let code = base;
  for (let n = 2; units.some((u) => u.ma === code); n++) code = `${base}_${n}`;
  return code;
}
