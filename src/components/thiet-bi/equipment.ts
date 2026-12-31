import { toIsoDate } from "@/lib/format";
import { parseDate } from "@/lib/kpi";

export interface FieldSpec {
  key: string;
  label: string;
  kind: "text" | "number" | "year";
}

export interface Kind {
  /** Mã trang trong danh mục đơn vị, cũng là phần #... trên thanh địa chỉ */
  page: "binh-ap-luc" | "thiet-bi-nang";
  table: string;
  title: string;
  /** Cách gọi đợt kiểm định của loại thiết bị này */
  check: string;
  fields: FieldSpec[];
  yearKey: string;
}

export const KINDS: Kind[] = [
  {
    page: "binh-ap-luc",
    table: "ThietBi_BinhApLuc",
    title: "Bình áp lực",
    check: "kiểm định",
    yearKey: "nam_van_hanh",
    fields: [
      { key: "ten_thiet_bi", label: "Tên thiết bị", kind: "text" },
      { key: "vi_tri", label: "Vị trí lắp đặt", kind: "text" },
      { key: "v_m3", label: "V (m³)", kind: "number" },
      { key: "plv_kgcm2", label: "P làm việc (kg/cm²)", kind: "number" },
      { key: "nam_van_hanh", label: "Năm vận hành", kind: "year" },
      { key: "so_dang_ky", label: "Số đăng ký", kind: "text" },
    ],
  },
  {
    page: "thiet-bi-nang",
    table: "ThietBi_ThietBiNang",
    title: "Thiết bị nâng",
    check: "kiểm định và thử tải",
    yearKey: "nam_su_dung",
    fields: [
      { key: "ten_thiet_bi", label: "Tên thiết bị", kind: "text" },
      { key: "vi_tri", label: "Vị trí lắp đặt", kind: "text" },
      { key: "tai_trong_tk", label: "Tải trọng thiết kế (tấn)", kind: "number" },
      { key: "tai_trong_lv", label: "Tải trọng làm việc (tấn)", kind: "number" },
      { key: "nam_su_dung", label: "Năm đưa vào sử dụng", kind: "year" },
      { key: "so_che_tao", label: "Số chế tạo", kind: "text" },
      { key: "so_dang_ky", label: "Số đăng ký", kind: "text" },
      { key: "bien_kiem_soat", label: "Biển kiểm soát", kind: "text" },
    ],
  },
];

export const LIFT_TYPES = ["Cầu trục", "Cổng trục", "Cần trục", "Palăng", "Tời", "Xe nâng", "Thang nâng", "Bàn nâng", "Khác"];

export interface Equipment {
  id: string;
  /** Mã đơn vị trong danh mục */
  section: string;
  order: number;
  /** Loại thiết bị nâng; bình áp lực để trống */
  type: string;
  corrosive: boolean;
  flammable: boolean;
  note: string;
  last: string;
  next: string;
  /** Ngày tiếp theo do người dùng tự nhập, không theo công thức */
  manual: boolean;
  values: Record<string, string>;
}

const isTrue = (v: unknown) => v === true || String(v).toLowerCase() === "true";
const str = (v: unknown) => String(v ?? "").trim();

export function toEquipment(kind: Kind, r: Record<string, unknown>): Equipment {
  const e: Equipment = {
    id: str(r.id),
    section: str(r.section),
    order: Number(r.order) || 0,
    type: str(r.loai_thiet_bi),
    corrosive: isTrue(r.moi_chat_an_mon),
    flammable: isTrue(r.moi_chat_chay_no),
    note: str(r.ghi_chu),
    last: toIsoDate(r.ngay_kd_gan_nhat),
    next: toIsoDate(r.ngay_kd_tiep_theo),
    manual: isTrue(r.ngay_kd_tu_chinh),
    values: Object.fromEntries(kind.fields.map((f) => [f.key, str(r[f.key])])),
  };
  if (!e.manual || !e.next) e.next = nextDate(kind, e);
  return e;
}

/** Ngày kiểm định tiếp theo theo công thức; thiếu dữ liệu thì "". */
export function nextDate(kind: Kind, e: Pick<Equipment, "last" | "values" | "corrosive" | "flammable">): string {
  const last = parseDate(e.last);
  if (!last) return "";
  let years = 1; // thiết bị nâng: kiểm định và thử tải hằng năm
  if (kind.page === "binh-ap-luc") {
    const since = parseInt(e.values[kind.yearKey], 10);
    if (Number.isNaN(since)) return "";
    // Bình trên 24 năm: 1 năm; trên 12 năm: 2 năm; còn lại 3 năm. Môi chất ăn mòn hoặc cháy nổ rút ngắn một bậc.
    const age = new Date().getFullYear() - since;
    const special = e.corrosive || e.flammable;
    years = age > 24 || (age > 12 && special) ? 1 : age > 12 || special ? 2 : 3;
  }
  return toIsoDate(new Date(last.getFullYear() + years, last.getMonth(), last.getDate()));
}

export type Status = "ok" | "soon" | "late" | "none";
export const STATUS_TEXT: Record<Status, string> = {
  ok: "Còn hạn", soon: "Sắp hết hạn (≤60 ngày)", late: "Quá hạn", none: "Chưa có ngày kiểm định",
};

/** Số ngày còn lại tới hạn; đúng ngày hạn là 0, quá hạn là số âm. */
export function daysLeft(iso: string): number | null {
  const d = parseDate(iso);
  if (!d) return null;
  const now = new Date();
  return Math.round((d.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
}

export function statusOf(e: Equipment): Status {
  const left = daysLeft(e.next);
  return left === null ? "none" : left < 0 ? "late" : left <= 60 ? "soon" : "ok";
}

export const fullName = (e: Equipment) => [e.type, e.values.ten_thiet_bi].filter(Boolean).join(" ");

/** Bản ghi để lưu xuống bảng, đúng tên cột cũ */
export function toRow(kind: Kind, e: Equipment): Record<string, unknown> {
  return {
    section: e.section,
    order: e.order,
    ...e.values,
    ngay_kd_gan_nhat: e.last,
    ngay_kd_tiep_theo: e.next,
    ngay_kd_tu_chinh: e.manual,
    ghi_chu: e.note,
    updatedAt: new Date().toISOString(),
    ...(kind.page === "binh-ap-luc"
      ? { moi_chat_an_mon: e.corrosive, moi_chat_chay_no: e.flammable }
      : { loai_thiet_bi: e.type }),
  };
}
