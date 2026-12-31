"use client";

import { useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { ErrorBox, Field, Modal } from "../Modal";
import { RULES_TABLE, type Course, type Rule } from "./training";

interface RuleModalProps {
  course: Course;
  rule: Rule;
  onClose: () => void;
  onSaved: (rule: Rule) => void;
}

export function RuleModal({ course, rule, onClose, onSaved }: RuleModalProps) {
  const [months, setMonths] = useState(String(rule.months));
  const [days, setDays] = useState(String(rule.warnDays));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next = { months: Number(months), warnDays: Number(days) };
    const whole = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
    if (!whole(next.months, 120)) return setError("Số tháng phải là số nguyên từ 1 đến 120.");
    if (!whole(next.warnDays, 365)) return setError("Số ngày báo trước phải là số nguyên từ 1 đến 365.");
    setError("");
    setBusy(true);
    try {
      const saved = unwrap(await supabase.from(RULES_TABLE)
        .upsert({ loai: course.key, thoi_han_thang: String(next.months), warn_days: next.warnDays }).select());
      if (!saved.length) throw new Error(ROW_GONE);
      onSaved(next);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Thời hạn ${course.title}`} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <p className="muted" style={{ marginBottom: 12 }}>Đổi ở đây làm thay đổi ngày tiếp theo và trạng thái của mọi người trong khoá.</p>
      <Field label="Huấn luyện lại sau (tháng) *" value={months} onChange={setMonths} autoFocus />
      <Field label="Báo sắp hết hạn trước (ngày) *" value={days} onChange={setDays} />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
