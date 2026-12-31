"use client";

import { FileSpreadsheet, Recycle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { logActivity } from "@/lib/activity";
import { vn } from "@/lib/number";
import { canEdit } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { ErrorBox, OkBox } from "../Modal";
import { Shell } from "../Shell";
import { clearDraft, readDraft, type Draft } from "./draft";
import {
  changeText, containers, FIELDS, garbage, GROUPS, hazardous, monthsOf, monthState, periodLabel, previousPeriod,
  rowsIn, sum, toWasteRow, WASTE_TABLE, type Amounts, type WasteRow,
} from "./waste";
import { WasteChart } from "./WasteChart";
import { WasteModal } from "./WasteModal";
import styles from "./WastePage.module.css";

const SLUG = "moi-truong"; // mã phân quyền giữ như trang cũ

export function WastePage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<WasteRow[] | null>(null);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    const { data, error } = await supabase.from(WASTE_TABLE).select("*");
    if (error) setLoadError(error.message);
    else setRows(data.map(toWasteRow));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <Recycle size={22} /> Xử lý chất thải
      </div>
      <div className="page-desc">Thống kê khối lượng và thể tích chất thải được xử lý.</div>
      {loadError ? (
        <div className={table.error} role="alert">
          Không tải được số liệu: {loadError}{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : !rows ? (
        <div className={table.empty}>Đang tải…</div>
      ) : (
        <Content rows={rows} setRows={setRows} editable={canEdit(user, SLUG)} />
      )}
    </Shell>
  );
}

type Dialog = { kind: "edit"; year: number; month: number } | { kind: "delete"; row: WasteRow } | null;

interface ContentProps {
  rows: WasteRow[];
  setRows: (update: (old: WasteRow[] | null) => WasteRow[]) => void;
  editable: boolean;
}

function Content({ rows, setRows, editable }: ContentProps) {
  const { user } = useAuth();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [quarter, setQuarter] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(readDraft);

  const close = useCallback(() => {
    setDialog(null);
    setDraft(readDraft());
  }, []);

  const firstYear = Math.min(today.getFullYear(), ...rows.map((r) => r.year));
  const years = Array.from({ length: today.getFullYear() - firstYear + 1 }, (_, i) => today.getFullYear() - i);
  const period = rowsIn(rows, year, quarter);
  const total = sum(period);
  const rowOf = (y: number, m: number) => rows.find((r) => r.year === y && r.month === m);
  const months = monthsOf(quarter).map((month) => {
    const row = rowOf(year, month);
    return { month, row, state: monthState(year, month, !!row, today) };
  });
  const missing = months.filter((m) => m.state === "missing");
  const label = periodLabel(year, quarter);

  const report = (action: "create" | "update" | "delete", verb: string, y: number, m: number, id: string) => {
    if (user) {
      void logActivity(user, {
        action, module: "Xử lý chất thải", detail: `đã ${verb} số liệu tháng ${m}/${y}`, ref_table: "moi_truong", ref_id: id,
      });
    }
    setNotice(`Đã ${verb} số liệu tháng ${m}/${y}.`);
  };
  const open = (d: Dialog) => {
    setNotice("");
    setError("");
    setDialog(d);
  };

  const exportExcel = async () => {
    setError("");
    setExporting(true);
    try {
      const { exportWaste } = await import("./export");
      await exportWaste(year, quarter, months, total);
    } catch (e) {
      setError(`Không xuất được Excel: ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className={styles.notice}>
        <OkBox>{notice}</OkBox>
        <ErrorBox>{error}</ErrorBox>
      </div>

      {editable && draft && !dialog && (
        <div className={styles.draft}>
          Bạn đang nhập dở tháng {draft.month}/{draft.year}, số liệu chưa được lưu lên hệ thống.
          <button className="btn btn-primary btn-sm" onClick={() => open({ kind: "edit", year: draft.year, month: draft.month })}>Nhập tiếp</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { clearDraft(); setDraft(null); }}>Bỏ bản nháp</button>
        </div>
      )}

      <div className="toolbar">
        <select className="inp" aria-label="Năm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => <option key={y} value={y}>Năm {y}</option>)}
        </select>
        <div className={styles.segments} role="group" aria-label="Lọc theo quý">
          {["Cả năm", "Quý I", "Quý II", "Quý III", "Quý IV"].map((name, q) => (
            <button key={q} aria-pressed={quarter === q} onClick={() => setQuarter(q)}>{name}</button>
          ))}
        </div>
        <div className="spacer" />
        <button className="btn btn-ghost" disabled={exporting} onClick={() => void exportExcel()}>
          <FileSpreadsheet size={16} /> {exporting ? "Đang xuất..." : "Xuất Excel"}
        </button>
      </div>

      <Stats rows={rows} total={total} year={year} quarter={quarter} entered={period.length} missing={missing.map((m) => m.month)} />

      <WasteChart title={`Rác thải theo tháng, ${label} (kg)`} months={months} />

      <div className={`table-wrap ${table.list} ${styles.table}`}>
        <table>
          <thead>
            <tr>
              <th rowSpan={2}>Tháng</th>
              {GROUPS.map((g) => <th key={g} colSpan={FIELDS.filter((f) => f.group === g).length}>{g}</th>)}
              {editable && <th rowSpan={2}>Thao tác</th>}
            </tr>
            <tr>{FIELDS.map((f) => <th key={f.key}>{f.short}<small> ({f.unit})</small></th>)}</tr>
          </thead>
          <tbody>
            {months.map(({ month, row, state }) => (
              <tr key={month} className={state === "missing" ? styles.missing : undefined}>
                <td className={styles.month}>Tháng {month}</td>
                {row ? (
                  <Cells values={row.values} />
                ) : (
                  <td colSpan={FIELDS.length} className={styles.none}>
                    {state === "future" ? "Chưa đến kỳ" : state === "missing" ? "Chưa nhập số liệu" : "Tháng này chưa nhập"}
                  </td>
                )}
                {editable && (
                  <td className={table.actions}>
                    {state !== "future" && (
                      <button className={`btn btn-sm ${row ? "btn-ghost" : "btn-primary"}`} onClick={() => open({ kind: "edit", year, month })}>
                        {row ? "Sửa" : "Nhập"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            <tr className={styles.total}>
              <td className={styles.month}>Tổng</td>
              <Cells values={total} />
              {editable && <td />}
            </tr>
          </tbody>
        </table>
      </div>

      {editable && dialog?.kind === "edit" && (
        <WasteModal
          year={dialog.year} month={dialog.month} row={rowOf(dialog.year, dialog.month)}
          others={rows.filter((r) => !(r.year === dialog.year && r.month === dialog.month))}
          author={user ? user.fullname || user.username : ""} onClose={close}
          onDelete={(row) => open({ kind: "delete", row })}
          onSaved={(saved) => {
            const existed = !!rowOf(saved.year, saved.month);
            setRows((old) => [...(old ?? []).filter((r) => r.id !== saved.id), saved]);
            report(existed ? "update" : "create", existed ? "cập nhật" : "nhập", saved.year, saved.month, saved.id);
            close();
          }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá số liệu" table={WASTE_TABLE} id={dialog.row.id} onClose={close}
          onDeleted={() => {
            const { id, year: y, month: m } = dialog.row;
            setRows((old) => (old ?? []).filter((r) => r.id !== id));
            clearDraft();
            report("delete", "xoá", y, m, id);
            close();
          }}
        >
          Xoá toàn bộ số liệu <b>tháng {dialog.row.month}/{dialog.row.year}</b>?
        </DeleteModal>
      )}
    </>
  );
}

function Cells({ values }: { values: Amounts }) {
  return FIELDS.map((f) => (
    <td key={f.key} data-label={`${f.label} (${f.unit})`} className={values[f.key] ? styles.num : `${styles.num} ${styles.zero}`}>
      {vn(values[f.key])}
    </td>
  ));
}

interface StatsProps {
  rows: WasteRow[];
  total: Amounts;
  year: number;
  quarter: number;
  entered: number;
  missing: number[];
}

function Stats({ rows, total, year, quarter, entered, missing }: StatsProps) {
  const before = previousPeriod(rows, year, quarter);
  const cards: Array<[string, (v: Amounts) => number, string]> = [
    ["Tổng rác thải", garbage, "kg"],
    ["Rác nguy hại (lỏng + rắn)", hazardous, "kg"],
    ["Rác không nguy hại", (v) => v.rac_knh, "kg"],
    ["Vỏ thùng các loại", containers, "cái"],
    ["Dầu nhớt thải", (v) => v.dau_nhot, "m³"],
    ["Nước thải", (v) => v.nuoc_thai, "m³"],
  ];
  return (
    <div className={styles.stats}>
      {cards.map(([name, of, unit]) => (
        <div key={name} className={styles.stat}>
          <span>{name}</span>
          <b>{vn(of(total))} <small>{unit}</small></b>
          <em>{before && changeText(of(total), of(before.total), before.label)}</em>
        </div>
      ))}
      <div className={`${styles.stat} ${missing.length ? styles.statWarn : ""}`}>
        <span>Số liệu đã nhập</span>
        <b>{entered}/{entered + missing.length} <small>tháng</small></b>
        <em>{missing.length ? `Thiếu tháng ${missing.join(", ")}` : entered ? "Đủ các tháng đã qua" : "Chưa đến kỳ nhập"}</em>
      </div>
    </div>
  );
}
