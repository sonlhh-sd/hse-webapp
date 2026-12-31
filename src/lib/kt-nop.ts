/**
 * Đơn vị chưa nộp số liệu Kiểm tra cấp 1, cấp 2.
 * Quy tắc giống public/assets/kt-nop.js (trang Kiểm tra các cấp còn dùng):
 * theo dõi từ 2026-04, tháng đã qua mà chưa có bản ghi thì tính là chưa nộp.
 */
import type { Profile } from "./profile";
import { unitNames, unitsOfPage, type UnitRow } from "./units";

const FROM = 2026 * 12 + 3; // 2026-04
const LEVELS = ["cap1", "cap2"] as const;
const LEVEL_LABEL = { cap1: "cấp 1", cap2: "cấp 2" };
const PAGE = "kiem-tra-cac-cap";

export interface InspectionRow {
  type: string | null;
  thang: string | null;
  donVi: string | null;
}

export interface MissingUnit {
  unit: string;
  months: string[];
}

function monthIndex(v: string | null): number | null {
  const s = String(v ?? "");
  const dmy = s.match(/^\d{1,2}\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return Number(dmy[2]) * 12 + Number(dmy[1]) - 1;
  const ym = s.match(/^(\d{4})-(\d{2})/);
  return ym ? Number(ym[1]) * 12 + Number(ym[2]) - 1 : null;
}

export function missingSubmissions(
  units: UnitRow[], rows: InspectionRow[], user: Profile, today: Date,
): MissingUnit[] {
  const { key } = unitNames(units);
  let tracked = unitsOfPage(units, PAGE);

  if (user.role !== "admin") {
    const mine =
      user.role === "user" && user.active && user.perms.includes(PAGE)
        ? new Set(user.ktUnits.map(key))
        : new Set<string>();
    tracked = tracked.filter((n) => mine.has(key(n)));
  }

  const submitted = new Set(rows.map((r) => `${key(r.donVi)}|${monthIndex(r.thang)}|${r.type}`));
  const current = today.getFullYear() * 12 + today.getMonth();

  return tracked.flatMap((unit) => {
    const months: string[] = [];
    for (let i = FROM; i < current; i++) {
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
