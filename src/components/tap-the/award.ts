import type { UnitNames } from "@/lib/units";
import { toArray } from "@/lib/profile";

export const AWARD_TABLE = "TapTheXuatSac";
/** Mỗi quý công nhận tối đa hai đơn vị */
export const MAX_UNITS = 2;
const START_YEAR = 2022; // năm đầu tiên có số liệu
const ROMAN = ["I", "II", "III", "IV"];

export interface Award {
  /** "<năm>-<quý>" */
  id: string;
  nam: number;
  quy: number;
  /** "xet": có xét công nhận; "tnld": không xét do tai nạn lao động */
  trangThai: "xet" | "tnld";
  donVi: string[];
  tnldIds: string[];
  ghiChu: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** Vụ việc từ trang Tai nạn - Sự cố; khách không đọc được tên */
export interface Accident {
  id: string;
  loai: string | null;
  thoiGian: string | null;
  ten?: string | null;
}

export function toAward(r: Record<string, unknown>): Award {
  const [nam, quy] = String(r.id).split("-").map(Number);
  return {
    id: String(r.id),
    nam: Number(r.nam) || nam,
    quy: Number(r.quy) || quy,
    trangThai: r.trangThai === "tnld" ? "tnld" : "xet",
    donVi: toArray(r.donVi).map((s) => s.trim()).filter(Boolean),
    tnldIds: toArray(r.tnldIds),
    ghiChu: String(r.ghiChu ?? ""),
    updatedBy: (r.updatedBy as string) || null,
    updatedAt: (r.updatedAt as string) || null,
  };
}

/** Quý đánh số liên tục (năm × 4 + quý, quý I = 0) để so sánh và cộng trừ. */
export const quarterIndex = (nam: number, quy: number) => nam * 4 + quy - 1;
export const currentQuarter = (today = new Date()) => quarterIndex(today.getFullYear(), Math.floor(today.getMonth() / 3) + 1);
export const quarterId = (i: number) => `${Math.floor(i / 4)}-${(i % 4) + 1}`;
export const quarterLabel = (i: number) => `${ROMAN[i % 4]}/${Math.floor(i / 4)}`;
export const roman = (i: number) => ROMAN[i % 4];

export function quarterRange(awards: Award[]): number[] {
  const first = quarterIndex(Math.min(START_YEAR, ...awards.map((a) => a.nam)), 1);
  return Array.from({ length: currentQuarter() - first + 1 }, (_, k) => first + k);
}

export function accidentsIn(list: Accident[], quarter: number): Accident[] {
  return list.filter((a) => {
    const m = a.thoiGian?.match(/^(\d{4})-(\d{2})/);
    return a.loai === "tai_nan_lao_dong" && !!m && quarterIndex(Number(m[1]), Math.ceil(Number(m[2]) / 3)) === quarter;
  });
}

export type CellState = "yes" | "no" | "accident" | "pending";
export const CELL_TEXT: Record<CellState, string> = {
  yes: "Được công nhận", no: "Không", accident: "Không xét do TNLĐ", pending: "Chưa có kết quả",
};

export function cellState(award: Award | undefined, unitKey: string, names: UnitNames): CellState {
  if (!award) return "pending";
  if (award.trangThai === "tnld") return "accident";
  return award.donVi.some((u) => names.key(u) === unitKey) ? "yes" : "no";
}
