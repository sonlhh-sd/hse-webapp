"use client";

import { ChevronLeft, ChevronRight, ListChecks, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { logActivity } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { INSPECTION_PAGE, managesUnit, missingSubmissions } from "@/lib/kt-nop";
import type { Profile } from "@/lib/profile";
import { supabase, unwrap } from "@/lib/supabase";
import { fetchUnits, unitNames, unitsOfPage, type UnitNames, type UnitRow } from "@/lib/units";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import { Bars } from "../Bars";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoadState } from "../LoadState";
import { OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import { DetailModal } from "./DetailModal";
import {
  canModify, countState, isMonthly, LEVEL_TEXT, levelText, MONTHLY_TABLE, monthKey, placeText, quarterOf, timeText,
  toInspection, VISIT_TABLE, yearOf, type Inspection, type Level,
} from "./inspection";
import styles from "./InspectionPage.module.css";
import { MonthlyModal } from "./MonthlyModal";
import { SubmitTable } from "./SubmitTable";
import { VisitModal } from "./VisitModal";

const FIRST_YEAR = 2026; // năm đầu tiên có dữ liệu

interface Data {
  rows: Inspection[];
  units: UnitRow[];
  /** Tên đăng nhập → họ tên; chỉ Admin đọc được của mọi người */
  people: Map<string, string>;
}

async function loadData(): Promise<Data> {
  const [monthly, visits, units, people] = await Promise.all([
    supabase.from(MONTHLY_TABLE).select("*"),
    supabase.from(VISIT_TABLE).select("*"),
    fetchUnits(),
    supabase.from("profiles").select("username,fullname"),
  ]);
  return {
    rows: [...unwrap(monthly), ...unwrap(visits)].map(toInspection),
    units,
    people: new Map((people.data ?? []).map((p) => [p.username, p.fullname || p.username])),
  };
}

export function InspectionPage() {
  const { user, loading } = useAuth();
  // Tải lại khi đổi người đăng nhập, để có họ tên người nhập
  const userId = user?.id;
  const load = useCallback(() => {
    void userId;
    return loadData();
  }, [userId]);
  const { data, setData, error, reload } = useLoad(load);

  return (
    <Shell>
      <PageTitle icon={ListChecks} title="Kiểm tra các cấp">Kết quả kiểm tra an toàn cấp 1, 2, 3, 4 và các đợt kiểm tra khác.</PageTitle>
      {!data || loading ? (
        <LoadState error={error} retry={() => void reload()} />
      ) : (
        <Content data={data} user={user} setRows={(update) => setData((old) => old && { ...old, rows: update(old.rows) })} />
      )}
    </Shell>
  );
}

type Dialog =
  | { kind: "detail" | "edit" | "delete"; row: Inspection }
  | { kind: "monthly"; level: Level; unit: string; month: number }
  | { kind: "visit" }
  | null;

interface ContentProps {
  data: Data;
  user: Profile | null;
  setRows: (update: (old: Inspection[]) => Inspection[]) => void;
}

function Content({ data, user, setRows }: ContentProps) {
  const [tab, setTab] = useState<"report" | "list">("report");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setDialog(null), []);
  const { rows, units } = data;
  const names = unitNames(units);
  const pageUnits = unitsOfPage(units, INSPECTION_PAGE);
  const mine = user && user.role !== "admin" ? pageUnits.filter((u) => managesUnit(user, u, names)) : [];
  const author = user?.username ?? "";

  const missing = user
    ? missingSubmissions(units, rows.map((r) => ({ type: r.level, thang: r.month === null ? null : monthKey(r.month), donVi: r.unit })), user, new Date())
    : [];

  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const saved = (row: Inspection, isNew: boolean) => {
    setRows((old) => [...old.filter((r) => r.id !== row.id), row]);
    report(isNew ? "create" : "update", row);
  };
  const report = (action: "create" | "update" | "delete", row: Inspection) => {
    const detail = `${{ create: "nhập", update: "sửa", delete: "xoá" }[action]} kiểm tra ${levelText(row)}, ${timeText(row)}, ${placeText(row, names)}`;
    if (user) void logActivity(user, { action, module: "Kiểm tra các cấp", detail: `đã ${detail}`, ref_table: "kiem_tra", ref_id: row.id });
    setNotice(`Đã ${detail}.`);
    close();
  };

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox></div>
      {user?.role === "user" && user.perms.includes(INSPECTION_PAGE) && (
        <p className="muted">
          {mine.length
            ? `Bạn phụ trách: ${mine.join(", ")}. Bấm vào ô của đơn vị mình trong bảng tình hình nộp để nhập hoặc sửa.`
            : "Bạn chưa được giao đơn vị nào nên hiện chỉ xem được. Liên hệ Admin để được giao đơn vị."}
        </p>
      )}
      {missing.length > 0 && (
        <div className={table.error} style={{ marginBottom: 14 }}>
          <b>Chưa nhập số liệu kiểm tra cấp 1, cấp 2</b> <span>(tháng không ghi chú cấp là thiếu cả hai)</span>
          {missing.map((m) => <div key={m.unit}><b>{m.unit}</b>: {m.months.join(", ")}</div>)}
        </div>
      )}
      <div className="toolbar">
        <div className={styles.tabs} role="tablist">
          <button role="tab" aria-selected={tab === "report"} onClick={() => setTab("report")}>Báo cáo</button>
          <button role="tab" aria-selected={tab === "list"} onClick={() => setTab("list")}>Danh sách</button>
        </div>
        <div className="spacer" />
        {user?.role === "admin" && (
          <button className="btn btn-accent" onClick={() => open({ kind: "visit" })}><Plus size={16} /> Nhập cấp 3, 4, khác</button>
        )}
      </div>

      {tab === "report" ? (
        <Report
          rows={rows} units={pageUnits} mine={mine} names={names} user={user}
          onOpen={(row) => open({ kind: "detail", row })}
          onAdd={(level, unit, month) => open({ kind: "monthly", level, unit, month })}
        />
      ) : (
        <InspectionList rows={rows} units={pageUnits} mine={mine} names={names} people={data.people} onOpen={(row) => open({ kind: "detail", row })} />
      )}

      {dialog?.kind === "detail" && (
        <DetailModal
          row={dialog.row} names={names} author={data.people.get(dialog.row.createdBy) ?? dialog.row.createdBy} onClose={close}
          {...(canModify(user, dialog.row, names) && {
            onEdit: () => setDialog({ kind: "edit", row: dialog.row }), onDelete: () => setDialog({ kind: "delete", row: dialog.row }),
          })}
        />
      )}
      {dialog?.kind === "monthly" && (
        <MonthlyModal level={dialog.level} unit={dialog.unit} month={dialog.month} author={author} onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "edit" && isMonthly(dialog.row.level) && dialog.row.month !== null && (
        <MonthlyModal
          level={dialog.row.level} unit={dialog.row.unit} month={dialog.row.month} row={dialog.row} author={author} onClose={close} onSaved={saved}
        />
      )}
      {(dialog?.kind === "visit" || (dialog?.kind === "edit" && !isMonthly(dialog.row.level))) && (
        <VisitModal row={dialog.kind === "edit" ? dialog.row : undefined} author={author} onClose={close} onSaved={saved} />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá phiếu kiểm tra" table={isMonthly(dialog.row.level) ? MONTHLY_TABLE : VISIT_TABLE} id={dialog.row.id} onClose={close}
          onDeleted={() => { setRows((old) => old.filter((r) => r.id !== dialog.row.id)); report("delete", dialog.row); }}
        >
          Xoá phiếu <b>{levelText(dialog.row)}, {timeText(dialog.row)}, {placeText(dialog.row, names)}</b>?
        </DeleteModal>
      )}
    </>
  );
}

interface ReportProps {
  rows: Inspection[];
  units: string[];
  mine: string[];
  names: UnitNames;
  user: Profile | null;
  onOpen: (row: Inspection) => void;
  onAdd: (level: Level, unit: string, month: number) => void;
}

function Report({ rows, units, mine, names, user, onOpen, onAdd }: ReportProps) {
  const now = new Date();
  const lastYear = Math.max(FIRST_YEAR, now.getFullYear());
  const [year, setYear] = useState(lastYear);
  const [quarter, setQuarter] = useState(Math.floor(now.getMonth() / 3) + 1);

  const ofYear = rows.filter((r) => yearOf(r) === year);
  const monthly = ofYear.filter((r) => isMonthly(r.level) && quarterOf(r) === quarter);
  const visits = ofYear.filter((r) => !isMonthly(r.level)).sort((a, b) => a.date.localeCompare(b.date));

  // Đơn vị của trang, cộng đơn vị chỉ còn trong số liệu cũ
  const shown = new Map(units.map((u) => [names.key(u), u]));
  for (const r of monthly) if (!shown.has(names.key(r.unit))) shown.set(names.key(r.unit), names.label(r.unit));

  const sums = (key: string | null, level: Level) => {
    const list = monthly.filter((r) => r.level === level && (key === null || names.key(r.unit) === key));
    const violations = list.flatMap((r) => r.violations);
    return list.length
      ? [list.reduce((s, r) => s + r.times, 0), violations.length, countState(violations, "done"), countState(violations, "doing")]
      : null;
  };
  const cells = (key: string | null, level: Level) => {
    const s = sums(key, level);
    return s ? s.map((n, i) => <td key={`${level}${i}`}>{n}</td>) : <td key={level} colSpan={4} className="muted">Chưa nhập</td>;
  };

  const types = new Map<string, number>();
  for (const v of ofYear.flatMap((r) => r.violations)) for (const t of v.types) types.set(t, (types.get(t) ?? 0) + 1);

  return (
    <>
      <div className={styles.period}>
        <button className="btn btn-ghost btn-sm" aria-label="Năm trước" disabled={year <= FIRST_YEAR} onClick={() => setYear(year - 1)}><ChevronLeft size={16} /></button>
        <b>{year}</b>
        <button className="btn btn-ghost btn-sm" aria-label="Năm sau" disabled={year >= lastYear} onClick={() => setYear(year + 1)}><ChevronRight size={16} /></button>
        {["I", "II", "III", "IV"].map((q, i) => (
          <button key={q} className={`btn btn-sm ${quarter === i + 1 ? "" : "btn-ghost"}`} aria-pressed={quarter === i + 1} onClick={() => setQuarter(i + 1)}>Quý {q}</button>
        ))}
      </div>

      <SubmitTable
        rows={rows} units={units} mine={mine} names={names} firstMonth={year * 12 + (quarter - 1) * 3}
        canAdd={(unit) => user?.role === "user" && managesUnit(user, unit, names)} onOpen={onOpen} onAdd={onAdd}
      />

      <h2 className={styles.h}>Kết quả cấp 1 và cấp 2 trong quý</h2>
      <div className="table-wrap">
        <table className={styles.grid}>
          <thead>
            <tr><th rowSpan={2}>Đơn vị</th><th colSpan={4}>Cấp 1</th><th colSpan={4}>Cấp 2</th></tr>
            <tr>{[1, 2].flatMap((l) => ["Số lần", "Vi phạm", "Đã khắc phục", "Đang khắc phục"].map((h) => <th key={l + h}>{h}</th>))}</tr>
          </thead>
          <tbody>
            {[...shown].map(([key, unit]) => (
              <tr key={key} className={mine.includes(unit) ? styles.mine : undefined}><th scope="row">{unit}</th>{cells(key, "cap1")}{cells(key, "cap2")}</tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Tổng cộng</th>{cells(null, "cap1")}{cells(null, "cap2")}</tr></tfoot>
        </table>
      </div>

      <h2 className={styles.h}>Kiểm tra cấp 3, cấp 4 và khác trong năm {year}</h2>
      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead><tr><th>Loại kiểm tra</th><th>Ngày</th><th>Nơi kiểm tra</th><th>Vi phạm</th><th>Đã khắc phục</th><th>Đang khắc phục</th></tr></thead>
          <tbody>
            {!visits.length && <tr><td colSpan={6} className={table.empty}>Chưa có đợt kiểm tra nào trong năm này.</td></tr>}
            {visits.map((r) => (
              <tr key={r.id}>
                <td className={table.name}><button className={styles.link} onClick={() => onOpen(r)}>{levelText(r)}</button></td>
                <td data-label="Ngày">{formatDate(r.date)}</td>
                <td data-label="Nơi kiểm tra" className={table.wrap}>{r.place}</td>
                <td data-label="Vi phạm">{r.violations.length}</td>
                <td data-label="Đã khắc phục">{countState(r.violations, "done")}</td>
                <td data-label="Đang khắc phục">{countState(r.violations, "doing")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 20 }}>
        {types.size ? (
          <Bars title={`Vi phạm theo phân loại, cả năm ${year}`} items={[...types].sort((a, b) => b[1] - a[1])} percent />
        ) : (
          <div className={table.empty}>Năm {year} chưa ghi nhận vi phạm nào.</div>
        )}
      </div>
      <Guide />
    </>
  );
}

function Guide() {
  return (
    <details className={`card ${styles.guide}`}>
      <summary>Quy định 4 cấp kiểm tra ATSKMT tại Vietsovpetro</summary>
      <ul>
        <li><b>Cấp 1, hàng ngày:</b> người chỉ huy làm việc thực hiện mỗi ngày.</li>
        <li><b>Cấp 2, công trình:</b> lãnh đạo đơn vị sản xuất, không ít hơn 1 lần mỗi tuần.</li>
        <li><b>Cấp 3, xí nghiệp:</b> Hội đồng thường trực về ATVSLĐ&amp;BVMT tại xí nghiệp, không ít hơn 1 lần mỗi 6 tháng.</li>
        <li><b>Cấp 4, Vietsovpetro:</b> đoàn kiểm tra theo quyết định của Vietsovpetro, không ít hơn 1 lần mỗi năm.</li>
        <li>Ngoài ra còn các đợt thanh tra, kiểm tra hai phía và của cơ quan chức năng có thẩm quyền.</li>
      </ul>
    </details>
  );
}

const MINE = "*mine";

interface ListProps {
  rows: Inspection[];
  units: string[];
  mine: string[];
  names: UnitNames;
  people: Map<string, string>;
  onOpen: (row: Inspection) => void;
}

function InspectionList({ rows, units, mine, names, people, onOpen }: ListProps) {
  const [level, setLevel] = useState("");
  const [unit, setUnit] = useState(mine.length ? MINE : "");
  const [quarter, setQuarter] = useState("");
  const [year, setYear] = useState("");
  const wanted = unit === MINE ? mine : unit ? [unit] : null;
  const sortKey = (r: Inspection) => (r.month !== null ? `${monthKey(r.month)}-00` : r.date);

  const shown = rows
    .filter((r) => (!level || r.level === level) && (!quarter || quarterOf(r) === Number(quarter)) && (!year || yearOf(r) === Number(year)))
    .filter((r) => !wanted || (isMonthly(r.level) && wanted.some((u) => names.key(u) === names.key(r.unit))))
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)) || a.unit.localeCompare(b.unit, "vi") || a.level.localeCompare(b.level));

  return (
    <>
      <div className="toolbar">
        <select className="inp" aria-label="Loại kiểm tra" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">Tất cả loại</option>
          {Object.entries(LEVEL_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={`inp ${table.filter}`} aria-label="Đơn vị" value={unit} onChange={(e) => setUnit(e.target.value)}>
          {mine.length > 0 && <option value={MINE}>Đơn vị của tôi</option>}
          <option value="">Tất cả đơn vị</option>
          {units.map((u) => <option key={u}>{u}</option>)}
        </select>
        <select className="inp" aria-label="Quý" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
          <option value="">Tất cả quý</option>
          {[1, 2, 3, 4].map((q) => <option key={q} value={q}>Quý {q}</option>)}
        </select>
        <select className="inp" aria-label="Năm" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Tất cả năm</option>
          {[...new Set(rows.map(yearOf))].sort((a, b) => b - a).map((y) => <option key={y}>{y}</option>)}
        </select>
        <div className="spacer" />
        <span className="muted">{shown.length} phiếu</span>
      </div>
      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead><tr><th>Thời gian</th><th>Loại</th><th>Đơn vị / Nơi kiểm tra</th><th>Số lần</th><th>Vi phạm</th><th>Người nhập</th></tr></thead>
          <tbody>
            {!shown.length && <tr><td colSpan={6} className={table.empty}>Không có phiếu nào khớp bộ lọc.</td></tr>}
            {shown.map((r) => {
              const doing = countState(r.violations, "doing");
              return (
                <tr key={r.id}>
                  <td className={table.name}><button className={styles.link} onClick={() => onOpen(r)}>{timeText(r)}</button></td>
                  <td data-label="Loại" className={table.wrap}>{levelText(r)}</td>
                  <td data-label="Đơn vị / Nơi kiểm tra" className={table.wrap}>{placeText(r, names)}</td>
                  <td data-label="Số lần">{r.month !== null ? r.times : "—"}</td>
                  <td data-label="Vi phạm">{r.violations.length}{doing > 0 && <span className={table.sub}>{doing} đang khắc phục</span>}</td>
                  <td data-label="Người nhập">{people.get(r.createdBy) ?? r.createdBy}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
