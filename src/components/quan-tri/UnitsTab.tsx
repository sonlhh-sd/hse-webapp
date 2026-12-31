"use client";

import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { fetchAllowOther, unitNames } from "@/lib/units";
import { useLoad } from "@/lib/use-load";
import table from "../dataTable.module.css";
import { ErrorBox, OkBox, Tick } from "../Modal";
import { applyName, findUses, GROUPS, outdated, UNIT_PAGES, type Unit, type UnitUse } from "./admin";
import type { AdminData } from "./AdminPage";
import styles from "./AdminPage.module.css";
import { UnitModal } from "./UnitModal";
import { ConfirmModal } from "./UsersTab";

interface UnitsTabProps {
  data: AdminData;
  update: (patch: (old: AdminData) => Partial<AdminData>) => void;
  reload: () => Promise<void>;
}

type Dialog = { kind: "add" } | { kind: "edit" | "toggle" | "delete"; unit: Unit } | { kind: "rename"; unit: Unit; uses: UnitUse[] } | null;

const countText = (uses: UnitUse[]) => uses.map((u) => `${u.target.label}: ${u.rows.length}`);
const total = (uses: UnitUse[]) => uses.reduce((n, u) => n + u.rows.length, 0);

export function UnitsTab({ data, update, reload }: UnitsTabProps) {
  const [all, setAll] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => setDialog(null), []);

  const sorted = [...data.units].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.ten.localeCompare(b.ten, "vi"));
  const shown = sorted.filter((u) => all || u.active !== false);

  const patchUnit = async (ma: string, patch: Partial<Unit>) => {
    const saved = unwrap(await supabase.from("DonVi").update({ ...patch, updated_at: new Date().toISOString() }).eq("ma", ma).select("ma"));
    if (!saved.length) throw new Error(ROW_GONE);
    update((old) => ({ units: old.units.map((u) => (u.ma === ma ? { ...u, ...patch } : u)) }));
  };
  const run = async (action: () => Promise<string>) => {
    setNotice("");
    setError("");
    setBusy(true);
    try {
      setNotice(await action());
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };
  const open = (d: Dialog) => {
    setNotice("");
    setError("");
    setDialog(d);
  };

  const togglePage = (u: Unit, page: string) => run(async () => {
    const on = !u.pages.includes(page);
    await patchUnit(u.ma, { pages: on ? [...u.pages, page] : u.pages.filter((p) => p !== page) });
    return `Đã ${on ? "bật" : "tắt"} ${u.ten} ở trang ${UNIT_PAGES[page]}.`;
  });
  const move = (u: Unit, step: 1 | -1) => run(async () => {
    const next = shown[shown.indexOf(u) + step];
    const list = sorted.filter((x) => x !== u);
    list.splice(list.indexOf(next) + (step === 1 ? 1 : 0), 0, u);
    try {
      for (const [i, x] of list.entries()) if (x.sort !== (i + 1) * 10) await patchUnit(x.ma, { sort: (i + 1) * 10 });
    } catch (e) {
      await reload();
      throw e;
    }
    return `Đã đổi thứ tự ${u.ten}.`;
  });

  /** Lưu xong đơn vị; nếu vừa đổi tên thì tìm bản ghi còn mang tên cũ */
  const saved = async (unit: Unit, renamed: boolean, isNew: boolean) => {
    const units = isNew ? [...data.units, unit] : data.units.map((u) => (u.ma === unit.ma ? unit : u));
    update(() => ({ units }));
    close();
    setNotice(`Đã ${isNew ? "thêm" : "lưu"} ${unit.ten}.`);
    if (!renamed) return;
    try {
      const names = unitNames(units);
      const uses = outdated(await findUses(unit, names), unit, names);
      if (uses.length) setDialog({ kind: "rename", unit, uses });
    } catch (e) {
      setError(`Đã đổi tên, nhưng chưa rà được các bản ghi cũ: ${errorMessage(e)}`);
    }
  };

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox><ErrorBox>{error}</ErrorBox></div>
      <div className="toolbar">
        <p className="muted" style={{ flex: "1 1 340px", margin: 0 }}>Đánh dấu ở cột của trang nào thì trang đó được chọn đơn vị này. Đổi tên đơn vị không làm mất số liệu cũ.</p>
        <label className="muted"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Hiện cả đơn vị đã ngừng</label>
        <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm đơn vị</button>
      </div>
      <div className={`table-wrap ${table.list} ${styles.unitTable}`}>
        <table>
          <thead>
            <tr><th>Tên đơn vị</th>{Object.values(UNIT_PAGES).map((t) => <th key={t}>{t}</th>)}<th /></tr>
          </thead>
          <tbody>
            {shown.map((u, i) => (
              <tr key={u.ma} className={u.active === false ? styles.stopped : undefined}>
                <td className={table.name}>
                  {u.ten}
                  <span className={table.sub}>{GROUPS[u.nhom] ?? u.nhom}{u.active === false && ", đã ngừng"}{u.ten_cu.length > 0 && `. Tên cũ: ${u.ten_cu.join(", ")}`}</span>
                </td>
                {Object.entries(UNIT_PAGES).map(([page, title]) => (
                  <td key={page} data-label={title}>
                    <input type="checkbox" aria-label={`${u.ten}: ${title}`} checked={u.pages.includes(page)} disabled={busy} onChange={() => void togglePage(u, page)} />
                  </td>
                ))}
                <td className={table.actions}>
                  <button className="btn btn-ghost btn-sm" aria-label="Đưa lên" disabled={busy || i === 0} onClick={() => void move(u, -1)}><ArrowUp size={14} /></button>
                  <button className="btn btn-ghost btn-sm" aria-label="Đưa xuống" disabled={busy || i === shown.length - 1} onClick={() => void move(u, 1)}><ArrowDown size={14} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", unit: u })}>Sửa</button>
                  {!u.he_thong && (
                    <>
                      <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "toggle", unit: u })}>{u.active === false ? "Bật lại" : "Ngừng"}</button>
                      <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", unit: u })}>Xoá</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <OtherSetting />

      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <UnitModal unit={dialog.kind === "edit" ? dialog.unit : undefined} units={data.units} onClose={close} onSaved={(u, renamed, isNew) => void saved(u, renamed, isNew)} />
      )}
      {dialog?.kind === "toggle" && (
        <ConfirmModal
          title={dialog.unit.active === false ? "Bật lại đơn vị" : "Ngừng đơn vị"} button={dialog.unit.active === false ? "Bật lại" : "Ngừng"} onClose={close}
          action={async () => {
            const active = dialog.unit.active === false;
            await patchUnit(dialog.unit.ma, { active });
            setNotice(`Đã ${active ? "bật lại" : "ngừng"} ${dialog.unit.ten}.`);
            close();
          }}
        >
          {dialog.unit.active === false
            ? <>Cho phép chọn lại <b>{dialog.unit.ten}</b> ở các trang đã đánh dấu?</>
            : <>Ngừng <b>{dialog.unit.ten}</b>? Đơn vị không còn trong danh sách chọn, số liệu cũ vẫn xem bình thường.</>}
        </ConfirmModal>
      )}
      {dialog?.kind === "delete" && (
        <ConfirmModal
          title="Xoá đơn vị" button="Xoá" danger onClose={close}
          action={async () => {
            const uses = await findUses(dialog.unit, unitNames(data.units));
            if (uses.length) throw new Error(`còn ${total(uses)} bản ghi đang dùng (${countText(uses).join("; ")}). Hãy dùng “Ngừng” để giữ được số liệu cũ`);
            const gone = unwrap(await supabase.from("DonVi").delete().eq("ma", dialog.unit.ma).select("ma"));
            if (!gone.length) throw new Error(ROW_GONE);
            update((old) => ({ units: old.units.filter((u) => u.ma !== dialog.unit.ma) }));
            setNotice(`Đã xoá ${dialog.unit.ten}.`);
            close();
          }}
        >
          Xoá hẳn <b>{dialog.unit.ten}</b> khỏi danh mục? Hệ thống kiểm tra trước và chỉ xoá khi không còn số liệu nào dùng đơn vị này.
        </ConfirmModal>
      )}
      {dialog?.kind === "rename" && (
        <ConfirmModal
          title="Cập nhật số liệu cũ" button={`Cập nhật ${total(dialog.uses)} bản ghi`} onClose={close}
          action={async () => {
            const failed = await applyName(dialog.uses, dialog.unit, unitNames(data.units));
            if (failed) throw new Error(`${failed}/${total(dialog.uses)} bản ghi chưa đổi được. Bấm lại để thử tiếp`);
            setNotice(`Đã đổi ${total(dialog.uses)} bản ghi sang tên “${dialog.unit.ten}”.`);
            close();
            await reload();
          }}
        >
          <p>Các bản ghi sau còn mang tên cũ. Đổi hết sang <b>{dialog.unit.ten}</b>?</p>
          <ul>{countText(dialog.uses).map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="muted">Bỏ qua cũng được: hệ thống vẫn hiểu tên cũ là đơn vị này.</p>
        </ConfirmModal>
      )}
    </>
  );
}

const loadOther = () => fetchAllowOther("ke-hoach");

/** Cho phép gõ tên đơn vị ngoài danh mục. Hiện chỉ trang Kế hoạch dùng. */
function OtherSetting() {
  const { data: on, setData: setOn } = useLoad(loadOther);
  const [error, setError] = useState("");
  if (on === null) return null;

  const change = async (next: boolean) => {
    setError("");
    try {
      const row = unwrap(await supabase.from("TraCuuATVSLD").select("value").eq("key", "donvi_cauhinh"))[0];
      const config = row?.value ? JSON.parse(row.value) : {};
      unwrap(await supabase.from("TraCuuATVSLD").upsert({
        key: "donvi_cauhinh", value: JSON.stringify({ ...config, other: { ...config.other, "ke-hoach": next } }), updated_at: new Date().toISOString(),
      }).select());
      setOn(next);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
    }
  };
  return (
    <div className="card" style={{ marginTop: 18, padding: "14px 18px 6px" }}>
      <Tick label="Trang Kế hoạch: cho phép chọn “Khác” rồi gõ tên đơn vị ngoài danh mục" checked={on} onChange={(v) => void change(v)} />
      <ErrorBox>{error}</ErrorBox>
    </div>
  );
}
