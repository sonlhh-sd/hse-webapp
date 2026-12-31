"use client";

import { useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { ErrorBox, Field, Modal } from "../Modal";
import { LEVEL_TEXT, MONTHLY_TABLE, monthKey, monthText, toInspection, toStored, type Inspection, type Level } from "./inspection";
import { toDraft, ViolationEditor, violationError } from "./ViolationEditor";

interface MonthlyModalProps {
  level: Level;
  unit: string;
  month: number;
  row?: Inspection;
  author: string;
  onClose: () => void;
  onSaved: (row: Inspection, isNew: boolean) => void;
}

/** Nhập số liệu kiểm tra cấp 1 hoặc cấp 2 của một đơn vị trong một tháng */
export function MonthlyModal({ level, unit, month, row, author, onClose, onSaved }: MonthlyModalProps) {
  const [times, setTimes] = useState(row ? String(row.times) : "");
  const [violations, setViolations] = useState(() => (row?.violations ?? []).map(toDraft));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!/^\d+$/.test(times.trim())) return setError("Nhập số lần kiểm tra trong tháng (0 nếu không kiểm tra lần nào).");
    const bad = violationError(violations, true);
    if (bad) return setError(bad);
    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const values = {
        soLanKiemTra: String(Number(times)), soViPham: String(violations.length), violations: violations.map((v) => toStored(v, true)),
      };
      if (row) {
        const saved = unwrap(await supabase.from(MONTHLY_TABLE).update({ ...values, updatedBy: author, updatedAt: now }).eq("id", row.id).select());
        if (!saved.length) throw new Error(ROW_GONE);
        onSaved(toInspection(saved[0]), false);
        return;
      }
      const key = { type: level, thang: monthKey(month), donVi: unit };
      const same = unwrap(await supabase.from(MONTHLY_TABLE).select("id").eq("type", key.type).eq("thang", key.thang).eq("donVi", key.donVi));
      if (same.length) throw new Error("người khác vừa nhập số liệu tháng này. Tải lại trang để xem và sửa.");
      const saved = unwrap(await supabase.from(MONTHLY_TABLE)
        .insert({ id: `kt-${crypto.randomUUID()}`, ...key, ...values, createdBy: author, createdAt: now }).select());
      onSaved(toInspection(saved[0]), true);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Kiểm tra ${LEVEL_TEXT[level].toLowerCase()} · ${unit} · ${monthText(month)}`} width={760} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <Field label="Số lần kiểm tra trong tháng *" value={times} onChange={setTimes} autoFocus />
      <ViolationEditor items={violations} monthly onChange={setViolations} />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
