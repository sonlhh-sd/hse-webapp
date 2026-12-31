/**
 * Theo dõi việc nộp số liệu Kiểm tra cấp 1, cấp 2 (trang chủ và trang Kiểm tra các cấp).
 * Mỗi đơn vị mỗi tháng phải có một bản ghi cấp 1 và một bản ghi cấp 2, nhập "0 lần" vẫn tính là đã nộp.
 * Theo dõi từ 2026-04; nộp hết ngày 1 tháng sau là đúng hạn.
 */
import type { Profile } from "./profile";
import { unitNames, unitsOfPage, type UnitNames, type UnitRow } from "./units";

const FROM = 2026 * 12 + 3; // 2026-04
const DUE_DAY = 1;
const LEVELS = ["cap1", "cap2"] as const;
const LEVEL_LABEL = { cap1: "cấp 1", cap2: "cấp 2" };
export const INSPECTION_PAGE = "kiem-tra-cac-cap";

export interface InspectionRow {
  type: string | null;
  thang: string | null;
  donVi: string | null;
}

export interface MissingUnit {
  unit: string;
  months: string[];
}

/** "2026-04" → số tháng liên tục (năm × 12 + tháng, tháng 1 = 0) */
export function monthIndex(v: string | null): number | null {
  const s = String(v ?? "");
  const dmy = s.match(/^\d{1,2}\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return Number(dmy[2]) * 12 + Number(dmy[1]) - 1;
  const ym = s.match(/^(\d{4})-(\d{2})/);
  return ym ? Number(ym[1]) * 12 + Number(ym[2]) - 1 : null;
}

const indexOfDate = (d: Date) => d.getFullYear() * 12 + d.getMonth();

export type SubmitState = "ontime" | "late" | "missing" | "current" | "none";

/** Tình trạng nộp của một ô đơn vị × tháng × cấp */
export function submitState(month: number, record: { createdAt: string } | undefined, today: Date): SubmitState {
  if (record) {
    const due = new Date(Math.floor(month / 12), (month % 12) + 1, DUE_DAY + 1);
    return new Date(record.createdAt) >= due ? "late" : "ontime";
  }
  const current = indexOfDate(today);
  if (month < FROM || month > current) return "none";
  return month === current ? "current" : "missing";
}

/** Người dùng được nhập số liệu của đơn vị nào: Admin mọi đơn vị, còn lại theo phân công. */
export function managesUnit(user: Profile | null, unit: string, { key }: UnitNames): boolean {
  if (!user?.active) return false;
  if (user.role === "admin") return true;
  return user.role === "user" && user.perms.includes(INSPECTION_PAGE) && user.ktUnits.some((u) => key(u) === key(unit));
}

export function missingSubmissions(units: UnitRow[], rows: InspectionRow[], user: Profile, today: Date): MissingUnit[] {
  const names = unitNames(units);
  const { key } = names;
  const submitted = new Set(rows.map((r) => `${key(r.donVi)}|${monthIndex(r.thang)}|${r.type}`));

  return unitsOfPage(units, INSPECTION_PAGE).filter((u) => managesUnit(user, u, names)).flatMap((unit) => {
    const months: string[] = [];
    for (let i = FROM; i < indexOfDate(today); i++) {
      const lacking = LEVELS.filter((l) => !submitted.has(`${key(unit)}|${i}|${l}`));
      if (!lacking.length) continue;
      const label = `T${(i % 12) + 1}/${Math.floor(i / 12)}`;
      months.push(
        lacking.length === LEVELS.length
          ? label
          : `${label} (${lacking.map((l) => LEVEL_LABEL[l]).join(", ")})`,
      );
    }
    return months.length ? [{ unit, months }] : [];
  });
}
