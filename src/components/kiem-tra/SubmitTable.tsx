import { formatDate } from "@/lib/format";
import { submitState, type SubmitState } from "@/lib/kt-nop";
import type { UnitNames } from "@/lib/units";
import table from "../dataTable.module.css";
import { monthText, type Inspection, type Level } from "./inspection";
import styles from "./InspectionPage.module.css";

const LEVELS: Level[] = ["cap1", "cap2"];
const TEXT: Record<SubmitState, string> = { ontime: "Đã nộp", late: "Nộp trễ", missing: "Chưa nhập", current: "Trong kỳ", none: "—" };

interface SubmitTableProps {
  rows: Inspection[];
  units: string[];
  mine: string[];
  names: UnitNames;
  /** Tháng đầu quý */
  firstMonth: number;
  canAdd: (unit: string) => boolean;
  onOpen: (row: Inspection) => void;
  onAdd: (level: Level, unit: string, month: number) => void;
}

/** Bảng đơn vị × tháng × cấp: đơn vị nào đã nộp số liệu, đơn vị nào còn thiếu */
export function SubmitTable({ rows, units, mine, names, firstMonth, canAdd, onOpen, onAdd }: SubmitTableProps) {
  const today = new Date();
  const months = [firstMonth, firstMonth + 1, firstMonth + 2];
  const columns = months.flatMap((month) => LEVELS.map((level) => ({ month, level })));
  const find = (unit: string, month: number, level: Level) =>
    rows.find((r) => r.month === month && r.level === level && names.key(r.unit) === names.key(unit));

  if (!units.length) return <div className={table.empty}>Chưa có đơn vị nào được bật cho trang này (Quản trị hệ thống, mục Danh mục đơn vị).</div>;
  return (
    <>
      <h2 className={styles.h}>Tình hình nộp số liệu cấp 1 và cấp 2</h2>
      <div className="table-wrap">
        <table className={styles.grid}>
          <thead>
            <tr><th rowSpan={2}>Đơn vị</th>{months.map((m) => <th key={m} colSpan={2}>{monthText(m)}</th>)}</tr>
            <tr>{columns.map((c) => <th key={c.month + c.level}>{c.level === "cap1" ? "Cấp 1" : "Cấp 2"}</th>)}</tr>
          </thead>
          <tbody>
            {units.map((unit) => (
              <tr key={unit} className={mine.includes(unit) ? styles.mine : undefined}>
                <th scope="row">{unit}</th>
                {columns.map(({ month, level }) => {
                  const row = find(unit, month, level);
                  const state = submitState(month, row, today);
                  const add = !row && (state === "missing" || state === "current") && canAdd(unit);
                  const text = row ? <>{TEXT[state]}<small>{formatDate(row.createdAt)}</small></> : add ? <>{TEXT[state]}<small>Bấm để nhập</small></> : TEXT[state];
                  return (
                    <td key={month + level}>
                      {row || add ? (
                        <button className={`${styles.cell} ${styles[state]}`} onClick={() => (row ? onOpen(row) : onAdd(level, unit, month))}>{text}</button>
                      ) : (
                        <span className={`${styles.cell} ${styles[state]}`}>{text}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Số đơn vị đã nộp</th>
              {columns.map(({ month, level }) => {
                const n = units.filter((u) => find(u, month, level)).length;
                return <td key={month + level}>{n || submitState(month, undefined, today) !== "none" ? `${n}/${units.length}` : "—"}</td>;
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
