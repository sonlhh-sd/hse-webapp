"use client";

import { ArrowDown, ArrowUp, FileSpreadsheet, Plus, Wrench } from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { logActivity } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { ADMIN_HREF } from "@/lib/menu";
import { storedNumber, vn } from "@/lib/number";
import { canEdit } from "@/lib/profile";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { fetchUnits, type UnitRow } from "@/lib/units";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoadState } from "../LoadState";
import { ErrorBox, OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import {
  daysLeft, fullName, KINDS, LIFT_TYPES, STATUS_TEXT, statusOf, toEquipment, toRow, type Equipment, type Kind, type Status,
} from "./equipment";
import { EquipmentModal } from "./EquipmentModal";
import styles from "./EquipmentPage.module.css";

const SLUG = "quan-ly-thiet-bi";

interface Data {
  rows: Equipment[];
  units: UnitRow[];
}

export function EquipmentPage() {
  const [kind, setKind] = useState(KINDS[0]);

  useEffect(() => {
    const fromHash = KINDS.find((k) => `#${k.page}` === window.location.hash);
    if (fromHash) setKind(fromHash);
  }, []);

  return (
    <Shell>
      <PageTitle icon={Wrench} title="Quản lý thiết bị">Theo dõi hạn kiểm định bình áp lực và thiết bị nâng.</PageTitle>
      <div className={styles.tabs} role="tablist">
        {KINDS.map((k) => (
          <button
            key={k.page} role="tab" aria-selected={k === kind}
            onClick={() => { setKind(k); window.history.replaceState(null, "", `#${k.page}`); }}
          >
            {k.title}
          </button>
        ))}
      </div>
      <EquipmentTab key={kind.page} kind={kind} />
    </Shell>
  );
}

function EquipmentTab({ kind }: { kind: Kind }) {
  const load = useCallback(async (): Promise<Data> => {
    const [rows, units] = await Promise.all([supabase.from(kind.table).select("*"), fetchUnits()]);
    return { rows: unwrap(rows).map((r) => toEquipment(kind, r)), units };
  }, [kind]);
  const { data, setData, error, reload } = useLoad(load);
  return data ? (
    <Content kind={kind} data={data} reload={reload} setRows={(update) => setData((old) => old && { ...old, rows: update(old.rows) })} />
  ) : (
    <LoadState error={error} retry={() => void reload()} />
  );
}

type Dialog = { kind: "add" } | { kind: "edit" | "delete"; row: Equipment } | null;

interface ContentProps {
  kind: Kind;
  data: Data;
  setRows: (update: (old: Equipment[]) => Equipment[]) => void;
  reload: () => Promise<void>;
}

function Content({ kind, data, setRows, reload }: ContentProps) {
  const { user } = useAuth();
  const [unit, setUnit] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);
  const close = useCallback(() => setDialog(null), []);
  const editable = canEdit(user, SLUG);
  const lifting = kind.page === "thiet-bi-nang";
  const { rows } = data;

  // Đơn vị đang bật cho mục này, rồi tới đơn vị chỉ còn trong dữ liệu
  const active = data.units
    .filter((u) => u.active !== false && Array.isArray(u.pages) && u.pages.includes(kind.page))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const units = new Map(active.map((u) => [u.ma, u.ten]));
  for (const r of rows) {
    if (!units.has(r.section)) {
      const old = data.units.find((u) => u.ma === r.section)?.ten ?? r.section;
      units.set(r.section, old ? `${old} (không còn dùng)` : "Chưa phân đơn vị");
    }
  }
  const rank = [...units.keys()];
  const sorted = [...rows].sort((a, b) => rank.indexOf(a.section) - rank.indexOf(b.section) || a.order - b.order);
  const shown = sorted.filter((r) => (!unit || r.section === unit) && (!type || r.type === type) && (!status || statusOf(r) === status));
  const types = [...new Set([...LIFT_TYPES, ...rows.map((r) => r.type)])].filter((t) => t && rows.some((r) => r.type === t));

  const report = (action: "create" | "update" | "delete", row: Equipment) => {
    const verb = { create: "thêm", update: "sửa", delete: "xoá" }[action];
    const detail = `${verb} ${kind.title.toLowerCase()} “${fullName(row)}”`;
    if (user) void logActivity(user, { action, module: "Quản lý thiết bị", detail: `đã ${detail}`, ref_table: "thiet_bi", ref_id: row.id });
    setNotice(`Đã ${detail}.`);
    close();
  };
  const open = (d: Dialog) => {
    setNotice("");
    setError("");
    setDialog(d);
  };

  /** Đổi chỗ với thiết bị kề trên hoặc kề dưới trong cùng đơn vị */
  const move = async (row: Equipment, step: 1 | -1) => {
    const list = sorted.filter((r) => r.section === row.section);
    const from = list.indexOf(row);
    list.splice(from + step, 0, ...list.splice(from, 1));
    const changed = list.map((r, order) => ({ ...r, order })).filter((r) => rows.find((x) => x.id === r.id)!.order !== r.order);
    setNotice("");
    setError("");
    setMoving(true);
    try {
      const results = await Promise.all(changed.map((r) => supabase.from(kind.table).update({ order: r.order }).eq("id", r.id).select("id")));
      for (const r of results) if (!unwrap(r).length) throw new Error(ROW_GONE);
      setRows((old) => old.map((r) => changed.find((c) => c.id === r.id) ?? r));
    } catch (e) {
      setError(`Chưa đổi được thứ tự: ${errorMessage(e)}`);
      await reload();
    } finally {
      setMoving(false);
    }
  };

  const exportExcel = async () => {
    setError("");
    try {
      const { downloadExcel, num, text } = await import("@/lib/excel");
      const filters = [unit && units.get(unit), type, status && STATUS_TEXT[status]].filter(Boolean);
      await downloadExcel(`${lifting ? "ThietBiNang" : "BinhApLuc"}_${unit || "TatCa"}`, [{
        name: kind.title,
        title: `DANH SÁCH ${kind.title.toUpperCase()}${filters.length ? ` - ${filters.join(", ")}` : ""}`,
        header: [
          "STT", ...(lifting ? ["Loại thiết bị"] : []), "Đơn vị quản lý", ...kind.fields.map((f) => f.label),
          `Ngày ${kind.check} gần nhất`, `Ngày ${kind.check} tiếp theo`, "Trạng thái", "Ghi chú",
        ],
        widths: [6, ...(lifting ? [14] : []), 24, ...kind.fields.map((f, i) => (i === 0 ? 32 : f.kind === "text" ? 18 : 13)), 16, 16, 22, 34],
        rows: shown.map((r, i) => [
          num(i + 1), ...(lifting ? [text(r.type)] : []), text(units.get(r.section) ?? ""),
          ...kind.fields.map((f) => {
            const n = f.kind === "number" ? storedNumber(r.values[f.key]) : null;
            return n === null ? text(r.values[f.key]) : num(n);
          }),
          text(r.last ? formatDate(r.last) : ""), text(r.next ? formatDate(r.next) : ""), text(STATUS_TEXT[statusOf(r)]),
          text([r.corrosive && "Môi chất ăn mòn kim loại", r.flammable && "Môi chất cháy nổ", r.note].filter(Boolean).join("; ")),
        ]),
      }]);
    } catch (e) {
      setError(`Không xuất được Excel: ${errorMessage(e)}`);
    }
  };

  return (
    <>
      <OkBox>{notice}</OkBox>
      <ErrorBox>{error}</ErrorBox>
      <div className={styles.tiles}>
        {(Object.keys(STATUS_TEXT) as Status[]).map((s) => (
          <button key={s} className={`card ${styles[s]}`} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)}>
            <b>{rows.filter((r) => statusOf(r) === s).length}</b> {STATUS_TEXT[s]}
          </button>
        ))}
      </div>
      <div className={styles.charts}>
        <Bars title="Theo đơn vị" items={[...units].map(([ma, ten]) => [ten, rows.filter((r) => r.section === ma).length])} />
        {lifting && <Bars title="Theo loại" items={types.map((t) => [t, rows.filter((r) => r.type === t).length])} />}
      </div>

      <div className="toolbar">
        <select className={`inp ${table.filter}`} aria-label="Đơn vị" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">Tất cả đơn vị</option>
          {[...units].map(([ma, ten]) => <option key={ma} value={ma}>{ten}</option>)}
        </select>
        {lifting && (
          <select className={`inp ${table.filter}`} aria-label="Loại thiết bị" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Tất cả loại</option>
            {types.map((t) => <option key={t}>{t}</option>)}
          </select>
        )}
        <select className={`inp ${table.filter}`} aria-label="Hạn kiểm định" value={status} onChange={(e) => setStatus(e.target.value as Status | "")}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn btn-ghost" disabled={!shown.length} onClick={() => void exportExcel()}><FileSpreadsheet size={16} /> Xuất Excel</button>
        <div className="spacer" />
        <span className="muted">{shown.length} thiết bị</span>
        {editable && active.length > 0 && <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm thiết bị</button>}
      </div>
      {editable && !active.length && (
        <p className={table.error}>
          Chưa có đơn vị nào được bật cho mục {kind.title}. Vào <a href={ADMIN_HREF}>Quản trị hệ thống</a>, mục Danh mục đơn vị để bật.
        </p>
      )}

      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead>
            <tr>
              <th>STT</th><th>Tên thiết bị</th><th>Vị trí</th><th>{lifting ? "Tải trọng" : "Thông số"}</th><th>Năm</th>
              <th>{lifting ? "Số chế tạo / đăng ký" : "Số đăng ký"}</th><th>Gần nhất</th><th>Tiếp theo</th><th>Ghi chú</th>
              {editable && <th />}
            </tr>
          </thead>
          <tbody>
            {!shown.length && <tr><td colSpan={10} className={table.empty}>{rows.length ? "Không có thiết bị nào khớp bộ lọc." : "Chưa có thiết bị nào."}</td></tr>}
            {shown.map((r, i) => {
              const group = sorted.filter((x) => x.section === r.section);
              const at = group.indexOf(r);
              return (
                <Fragment key={r.id}>
                  {shown[i - 1]?.section !== r.section && (
                    <tr className={styles.group}><td colSpan={10}>{units.get(r.section)} <span>{shown.filter((x) => x.section === r.section).length} thiết bị</span></td></tr>
                  )}
                  <tr>
                    <td data-label="STT">{i + 1}</td>
                    <td className={table.name}>
                      {fullName(r)}
                      {r.values.bien_kiem_soat && <span className={table.sub}>Biển kiểm soát {r.values.bien_kiem_soat}</span>}
                    </td>
                    <td data-label="Vị trí" className={table.wrap}>{r.values.vi_tri || "—"}</td>
                    <td data-label={lifting ? "Tải trọng" : "Thông số"}>{lifting ? <Loads row={r} /> : <Vessel row={r} />}</td>
                    <td data-label="Năm">{r.values[kind.yearKey] || "—"}</td>
                    <td data-label={lifting ? "Số chế tạo / đăng ký" : "Số đăng ký"} className={table.wrap}>
                      {[r.values.so_che_tao, r.values.so_dang_ky].filter(Boolean).join(" / ") || "—"}
                    </td>
                    <td data-label="Kiểm định gần nhất">{formatDate(r.last)}</td>
                    <td data-label="Kiểm định tiếp theo"><NextCheck row={r} /></td>
                    <td data-label="Ghi chú" className={table.wrap}>
                      {[r.corrosive && "Môi chất ăn mòn kim loại", r.flammable && "Môi chất cháy nổ", r.note].filter(Boolean).join("; ") || "—"}
                    </td>
                    {editable && (
                      <td className={table.actions}>
                        <button className="btn btn-ghost btn-sm" aria-label="Đưa lên" disabled={moving || at === 0} onClick={() => void move(r, -1)}><ArrowUp size={14} /></button>
                        <button className="btn btn-ghost btn-sm" aria-label="Đưa xuống" disabled={moving || at === group.length - 1} onClick={() => void move(r, 1)}><ArrowDown size={14} /></button>
                        <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", row: r })}>Sửa</button>
                        <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", row: r })}>Xoá</button>
                      </td>
                    )}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {editable && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <EquipmentModal
          kind={kind} units={units} row={dialog.kind === "edit" ? dialog.row : undefined}
          defaults={{ section: unit || rank[0], type: type || LIFT_TYPES[0] }} author={user?.username ?? ""}
          orderIn={(section) => Math.max(-1, ...rows.filter((r) => r.section === section).map((r) => r.order)) + 1}
          onClose={close}
          onSaved={(saved, isNew) => {
            setRows((old) => (isNew ? [...old, saved] : old.map((r) => (r.id === saved.id ? saved : r))));
            report(isNew ? "create" : "update", saved);
          }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá thiết bị" table={kind.table} id={dialog.row.id} onClose={close}
          onDeleted={() => { setRows((old) => old.filter((r) => r.id !== dialog.row.id)); report("delete", dialog.row); }}
        >
          Xoá <b>{fullName(dialog.row)}</b> của {units.get(dialog.row.section)}?
        </DeleteModal>
      )}
    </>
  );
}

function Bars({ title, items }: { title: string; items: Array<[string, number]> }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  return (
    <div className="card">
      <b>{title}</b>
      <dl className={styles.bars}>
        {items.map(([name, n]) => (
          <div key={name}><dt>{name}</dt><dd><i style={{ width: `${(n / max) * 100}%` }} /> {n}</dd></div>
        ))}
      </dl>
    </div>
  );
}

function Vessel({ row }: { row: Equipment }) {
  const v = storedNumber(row.values.v_m3);
  const p = storedNumber(row.values.plv_kgcm2);
  if (v === null && p === null) return "—";
  return (
    <>
      {v !== null && <>V = {vn(v)} m³<br /></>}
      {p !== null && <>P<sub>lv</sub> = {vn(p)} kg/cm²</>}
    </>
  );
}

function Loads({ row }: { row: Equipment }) {
  const design = storedNumber(row.values.tai_trong_tk);
  const working = storedNumber(row.values.tai_trong_lv);
  if (design === null && working === null) return "—";
  if (design === null || working === null || design === working) return `${vn((design ?? working)!)} tấn`;
  return (
    <>
      Thiết kế {vn(design)} tấn<br />Làm việc {vn(working)} tấn
      {working > design && <span className={`${styles.badge} ${styles.late}`}>Vượt tải thiết kế</span>}
    </>
  );
}

function NextCheck({ row }: { row: Equipment }) {
  const left = daysLeft(row.next);
  if (left === null) return "—";
  const status = statusOf(row);
  return (
    <>
      {formatDate(row.next)}
      {row.manual && <span className="muted" title="Ngày tự nhập, không theo công thức"> (tự nhập)</span>}
      <span className={`${styles.badge} ${styles[status]}`}>
        {status === "late" ? `Quá hạn ${-left} ngày` : status === "soon" ? `Còn ${left} ngày` : "Còn hạn"}
      </span>
    </>
  );
}
