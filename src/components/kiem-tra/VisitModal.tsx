"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { toIsoDate } from "@/lib/format";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, Select } from "../Modal";
import {
  LEVEL_TEXT, MIN_TEAM, ROLES, toInspection, toStored, VISIT_LEVELS, VISIT_TABLE, type Inspection, type Level, type Member,
} from "./inspection";
import styles from "./InspectionPage.module.css";
import { toDraft, ViolationEditor, violationError } from "./ViolationEditor";

interface VisitModalProps {
  row?: Inspection;
  author: string;
  onClose: () => void;
  onSaved: (row: Inspection, isNew: boolean) => void;
}

/** Nhập một đợt kiểm tra cấp 3, cấp 4 hoặc khác */
export function VisitModal({ row, author, onClose, onSaved }: VisitModalProps) {
  const [level, setLevel] = useState<Level>(row?.level ?? "cap3");
  const [otherName, setOtherName] = useState(row?.otherName ?? "");
  const [date, setDate] = useState(row?.date ?? toIsoDate(new Date()));
  const [place, setPlace] = useState(row?.place ?? "");
  const [team, setTeam] = useState<Member[]>(() => {
    const list = row?.team ?? [];
    return [...list, ...Array.from({ length: Math.max(0, MIN_TEAM - list.length) }, () => ({ name: "", title: "", role: "" }))];
  });
  const [violations, setViolations] = useState(() => (row?.violations ?? []).map(toDraft));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const setMember = (at: number, patch: Partial<Member>) => setTeam(team.map((m, i) => (i === at ? { ...m, ...patch } : m)));

  const save = async () => {
    const members = team.filter((m) => m.name.trim() || m.title.trim() || m.role);
    const half = members.findIndex((m) => !m.name.trim() || !m.title.trim() || !m.role);
    if (level === "khac" && !otherName.trim()) return setError("Nhập tên loại kiểm tra.");
    if (!date) return setError("Chọn ngày kiểm tra.");
    if (!place.trim()) return setError("Nhập nơi kiểm tra.");
    if (half >= 0) return setError(`Đoàn kiểm tra, người thứ ${half + 1}: nhập đủ họ tên, chức danh và vai trò.`);
    if (members.length < MIN_TEAM) return setError(`Đoàn kiểm tra phải có ít nhất ${MIN_TEAM} người.`);
    const bad = violationError(violations, false);
    if (bad) return setError(bad);
    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const values = {
        type: level, tenKhac: level === "khac" ? otherName.trim() : "", ngayKT: date, noiKT: place.trim(),
        doanKT: JSON.stringify(members.map((m) => ({ ten: m.name.trim(), chucDanh: m.title.trim(), vaiTro: m.role }))),
        violations: violations.map((v) => toStored(v, false)),
      };
      const saved = unwrap(await (row
        ? supabase.from(VISIT_TABLE).update({ ...values, updatedBy: author, updatedAt: now }).eq("id", row.id).select()
        : supabase.from(VISIT_TABLE).insert({ id: `kt-${crypto.randomUUID()}`, ...values, createdBy: author, createdAt: now }).select()));
      if (!saved.length) throw new Error(ROW_GONE);
      onSaved(toInspection(saved[0]), !row);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={row ? "Sửa đợt kiểm tra" : "Nhập kiểm tra cấp 3, 4, khác"} width={820} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <div className={styles.two}>
        <Select
          label="Loại kiểm tra *" value={level} onChange={(v) => setLevel(v as Level)}
          options={Object.fromEntries(VISIT_LEVELS.map((l) => [l, LEVEL_TEXT[l]]))}
        />
        {level === "khac" && <Field label="Tên loại kiểm tra *" value={otherName} onChange={setOtherName} />}
        <DateField label="Ngày kiểm tra *" defaultValue={date} onChange={setDate} />
        <Field label="Nơi kiểm tra *" value={place} onChange={setPlace} />
      </div>
      <h4 className={styles.section}>Đoàn kiểm tra (ít nhất {MIN_TEAM} người)</h4>
      {team.map((m, i) => (
        <div key={i} className={styles.member}>
          <input className="inp" aria-label={`Họ và tên người ${i + 1}`} placeholder="Họ và tên" value={m.name} onChange={(e) => setMember(i, { name: e.target.value })} />
          <input className="inp" aria-label={`Chức danh người ${i + 1}`} placeholder="Chức danh" value={m.title} onChange={(e) => setMember(i, { title: e.target.value })} />
          <select className="inp" aria-label={`Vai trò người ${i + 1}`} value={m.role} onChange={(e) => setMember(i, { role: e.target.value })}>
            <option value="">-- Vai trò --</option>
            {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={`Bỏ người ${i + 1}`} onClick={() => setTeam(team.filter((_, x) => x !== i))}><X size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTeam([...team, { name: "", title: "", role: "" }])}><Plus size={14} /> Thêm người</button>
      <ViolationEditor items={violations} monthly={false} onChange={setViolations} />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
