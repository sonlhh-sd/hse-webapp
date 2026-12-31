"use client";

import { useState } from "react";
import { planStatus } from "@/lib/kpi";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import type { UnitNames } from "@/lib/units";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, TextArea } from "../Modal";
import { DONE, PLAN_TABLE, startOfToday, toPlan, type Plan, type PlanKind } from "./plan";
import { completionError } from "./PlanModals";
import styles from "./PlanPage.module.css";

const OTHER = "__khac__";
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

interface PlanEditModalProps {
  loai: PlanKind;
  plan?: Plan;
  author: string;
  /** Tên các đơn vị được gán cho trang Kế hoạch */
  units: string[];
  names: UnitNames;
  allowOther: boolean;
  onClose: () => void;
  onSaved: (plan: Plan) => void;
}

export function PlanEditModal({ loai, plan, author, units, names, allowOther, onClose, onSaved }: PlanEditModalProps) {
  const once = loai === "mot_lan";
  const known = (u: string) => units.some((x) => names.key(x) === names.key(u));

  const [name, setName] = useState(plan?.name ?? "");
  const lead = plan?.chuTri ? names.label(plan.chuTri) : "";
  const [leadChoice, setLeadChoice] = useState(lead && !known(lead) && allowOther ? OTHER : lead);
  const [leadOther, setLeadOther] = useState(lead && !known(lead) ? lead : "");
  const partners = (plan?.phoiHop ?? []).map(names.label);
  const [chosen, setChosen] = useState<string[]>(partners.filter((u) => known(u) || !allowOther));
  const [partnerOther, setPartnerOther] = useState(allowOther ? partners.filter((u) => !known(u)).join(", ") : "");
  const [coSo, setCoSo] = useState(plan?.coSo ?? "");
  const [ghiChu, setGhiChu] = useState(plan?.ghiChu ?? "");

  const [start, setStart] = useState(plan?.start ?? "");
  const [end, setEnd] = useState(plan?.end ?? "");
  const [done, setDone] = useState(plan?.status === DONE);
  const [completionDate, setCompletionDate] = useState(plan?.completionDate ?? "");
  const [completionReport, setCompletionReport] = useState(plan?.completionReport ?? "");

  const [allMonths, setAllMonths] = useState(plan?.allMonths ?? false);
  const [months, setMonths] = useState<number[]>(plan?.months ?? []);
  const [lastDay, setLastDay] = useState(plan ? plan.lastDay || !plan.execDay : true);
  const [execDay, setExecDay] = useState(plan?.execDay ? String(plan.execDay) : "");

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const leadOptions = lead && !known(lead) && !allowOther ? [...units, lead] : units;
  const partnerOptions = [...units, ...partners.filter((u) => !known(u) && !allowOther)];
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const validate = (): string => {
    if (!name.trim()) return "Vui lòng nhập nội dung công việc.";
    if (leadChoice === OTHER && !leadOther.trim()) return "Vui lòng nhập tên đơn vị chủ trì.";
    if (once) {
      if (!end) return "Vui lòng chọn hạn hoàn thành.";
      if (start && start > end) return "Ngày bắt đầu đang sau hạn hoàn thành.";
      return done ? completionError(completionDate, completionReport) : "";
    }
    if (!allMonths && !months.length) return "Vui lòng chọn tháng thực hiện.";
    if (!lastDay && !(Number.isInteger(Number(execDay)) && Number(execDay) >= 1 && Number(execDay) <= 31)) {
      return "Ngày thực hiện phải từ 1 đến 31.";
    }
    return "";
  };

  const save = async () => {
    const invalid = validate();
    if (invalid) return setError(invalid);
    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const others = partnerOther.split(",").map((s) => s.trim()).filter(Boolean);
      const values = {
        name: name.trim(),
        chuTri: leadChoice === OTHER ? leadOther.trim() : leadChoice,
        phoiHop: JSON.stringify([...chosen, ...others]), // cột kiểu chữ, các bản ghi cũ cũng lưu JSON
        coSo: coSo.trim(), ghiChu: ghiChu.trim(), updatedAt: now, updatedBy: author,
        ...(once
          ? {
              start: start || null, end,
              status: done ? DONE : planStatus({ status: null, start, end }, startOfToday()) === "Chưa bắt đầu" ? "Chưa bắt đầu" : "Đang thực hiện",
              completionDate: done ? completionDate : null,
              completionReport: done ? completionReport.trim() : null,
            }
          : {
              allMonths: String(allMonths), months: allMonths ? [] : [...months].sort((a, b) => a - b),
              lastDay: String(lastDay), execDay: lastDay ? null : String(Number(execDay)),
            }),
      };
      const table = supabase.from(PLAN_TABLE);
      const { data, error: err } = await (plan
        ? table.update(values).eq("id", plan.id)
        : table.insert({ ...values, id: crypto.randomUUID(), loai, pages: [], createdAt: now, createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onSaved(toPlan(data[0]));
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${plan ? "Sửa" : "Thêm"} ${once ? "công việc có kỳ hạn" : "công việc định kỳ"}`}
      width={620} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <TextArea label="Nội dung công việc *" value={name} onChange={setName} rows={2} />

      {once ? (
        <div className={styles.grid}>
          <DateField label="Ngày bắt đầu" defaultValue={start} onChange={setStart} />
          <DateField label="Hạn hoàn thành *" defaultValue={end} onChange={setEnd} />
        </div>
      ) : (
        <fieldset className={styles.set}>
          <legend>Lịch thực hiện *</legend>
          <Tick label="Hàng tháng" checked={allMonths} onChange={setAllMonths} />
          {!allMonths && (
            <div className={styles.chips}>
              {MONTHS.map((m) => (
                <Tick key={m} chip label={`T${m}`} checked={months.includes(m)} onChange={() => setMonths(toggle(months, m))} />
              ))}
            </div>
          )}
          <Tick label="Vào ngày cuối tháng" checked={lastDay} onChange={setLastDay} />
          {!lastDay && <Field label="Ngày trong tháng" type="number" min={1} value={execDay} onChange={setExecDay} placeholder="1–31" />}
        </fieldset>
      )}

      <div className="field">
        <label>
          Chủ trì
          <select className="inp" style={{ marginTop: 6, width: "100%", fontWeight: 400 }} value={leadChoice} onChange={(e) => setLeadChoice(e.target.value)}>
            <option value="">— Chọn đơn vị —</option>
            {leadOptions.map((u) => <option key={u}>{u}</option>)}
            {allowOther && <option value={OTHER}>Khác…</option>}
          </select>
        </label>
      </div>
      {leadChoice === OTHER && <Field label="Tên đơn vị chủ trì" value={leadOther} onChange={setLeadOther} />}

      <fieldset className={styles.set}>
        <legend>Phối hợp</legend>
        <div className={styles.chips}>
          {partnerOptions.map((u) => (
            <Tick key={u} chip label={u} checked={chosen.includes(u)} onChange={() => setChosen(toggle(chosen, u))} />
          ))}
        </div>
        {allowOther && (
          <Field label="Đơn vị khác (cách nhau bằng dấu phẩy)" value={partnerOther} onChange={setPartnerOther} />
        )}
      </fieldset>

      <TextArea label="Cơ sở" value={coSo} onChange={setCoSo} rows={2} placeholder="VD: Kế hoạch số..., Quyết định số..." />
      <TextArea label="Ghi chú" value={ghiChu} onChange={setGhiChu} rows={2} />

      {once && (
        <fieldset className={styles.set}>
          <Tick label="Đã hoàn thành" checked={done} onChange={setDone} />
          {done && (
            <>
              <DateField label="Ngày hoàn thành *" defaultValue={completionDate} onChange={setCompletionDate} />
              <TextArea label="Báo cáo hoàn thành *" value={completionReport} onChange={setCompletionReport} rows={3} />
            </>
          )}
        </fieldset>
      )}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}

function Tick({ label, checked, chip, onChange }: { label: string; checked: boolean; chip?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={chip ? styles.chip : styles.tick}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}
