import { toIsoDate } from "@/lib/format";
import { parseDate } from "@/lib/kpi";

export const PEOPLE_TABLE = "HuanLuyen-DaoTao_NhanSu";
export const RULES_TABLE = "HuanLuyen-DaoTao_CaiDat";
export const TRAINING_PAGE = "huan-luyen-dao-tao";

export interface Course {
  key: string;
  title: string;
  description: string;
  /** Thời hạn huấn luyện lại khi chưa cài đặt */
  months: number;
  subTypes?: string[];
}

export const COURSES: Course[] = [
  { key: "nhom1", title: "ATVSLĐ Nhóm 1", months: 24, description: "Người sử dụng lao động, người đứng đầu đơn vị, cán bộ quản lý" },
  { key: "nhom2", title: "ATVSLĐ Nhóm 2", months: 24, description: "Người làm công tác an toàn, vệ sinh lao động" },
  { key: "nhom3", title: "ATVSLĐ Nhóm 3", months: 12, description: "Người lao động làm công việc có yêu cầu nghiêm ngặt về ATVSLĐ" },
  { key: "nhom4", title: "ATVSLĐ Nhóm 4", months: 24, description: "Người lao động không thuộc nhóm 1, 2, 3" },
  {
    key: "bosiet_foet", title: "T-BOSIET / T-FOET", months: 48, subTypes: ["T-BOSIET", "T-FOET"],
    description: "Huấn luyện thoát hiểm ngoài khơi: T-BOSIET (lần đầu) và T-FOET (huấn luyện lại)",
  },
  { key: "hoachat", title: "An toàn hoá chất", months: 12, description: "Theo Nghị định 44/2016/NĐ-CP và các quy định hiện hành" },
];

export interface Person {
  id: string;
  course: string;
  name: string;
  /** Danh số */
  pid: string;
  title: string;
  unit: string;
  last: string;
  note: string;
  subType: string;
  sort: number | null;
  createdAt: string;
}

export interface Rule {
  months: number;
  /** Báo sắp hết hạn trước bao nhiêu ngày */
  warnDays: number;
}

const str = (v: unknown) => String(v ?? "").trim();

export function toPerson(r: Record<string, unknown>): Person {
  const last = str(r.lastDate);
  return {
    id: str(r.id), course: str(r.loai_huan_luyen), name: str(r.name), pid: str(r.pid), title: str(r.title), unit: str(r.unit),
    last: toIsoDate(/^\d{4}-\d{2}$/.test(last) ? `${last}-01` : last),
    note: str(r.note), subType: str(r.subType), sort: r.sort == null ? null : Number(r.sort), createdAt: str(r.createdAt),
  };
}

export function rulesOf(rows: Array<Record<string, unknown>>): Record<string, Rule> {
  return Object.fromEntries(COURSES.map((c) => {
    const r = rows.find((x) => x.loai === c.key);
    return [c.key, { months: Number(r?.thoi_han_thang) || c.months, warnDays: Number(r?.warn_days) || 60 }];
  }));
}

/** Ngày gần nhất + số tháng; ngày 31 rơi vào tháng thiếu thì lấy ngày cuối tháng. */
export function nextDate(last: string, months: number): string {
  const d = parseDate(last);
  if (!d) return "";
  const lastDay = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), lastDay)));
}

export type State = "ok" | "soon" | "late" | "none";
export const STATE_TEXT: Record<State, string> = { ok: "Còn hiệu lực", soon: "Sắp hết hạn", late: "Hết hạn", none: "Chưa có ngày" };
export const STATE_BADGE: Record<State, string> = { ok: "badge-green", soon: "badge-orange", late: "badge-red", none: "badge-gray" };

export function stateOf(p: Person, rule: Rule): State {
  const next = parseDate(nextDate(p.last, rule.months));
  if (!next) return "none";
  const now = new Date();
  const left = Math.round((next.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  return left < 0 ? "late" : left <= rule.warnDays ? "soon" : "ok";
}

/** Đã huấn luyện thì ngày không thể ở tương lai: thường là nhập nhầm ngày hết hạn */
export const isFuture = (iso: string) => iso > toIsoDate(new Date());

/** So tên, danh số: bỏ hoa thường và khoảng trắng thừa */
export const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
