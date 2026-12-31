"use client";

import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { toInput, typedNumber, vn } from "@/lib/number";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { ErrorBox, Modal } from "../Modal";
import { clearDraft, readDraft, writeDraft } from "./draft";
import { amounts, FIELDS, GROUPS, toWasteRow, unusual, WASTE_TABLE, type Field, type FieldKey, type WasteRow } from "./waste";
import styles from "./WastePage.module.css";

interface WasteModalProps {
  year: number;
  month: number;
  row?: WasteRow;
  /** Số liệu các tháng khác, để phát hiện số bất thường */
  others: WasteRow[];
  author: string;
  onClose: () => void;
  onDelete: (row: WasteRow) => void;
  onSaved: (row: WasteRow) => void;
}

const parse = (s: string) => (s.trim() ? typedNumber(s) : 0);

function fieldError(field: Field, text: string): string {
  const n = parse(text);
  if (n === null) return "Không phải số hợp lệ";
  return field.unit === "cái" && !Number.isInteger(n) ? "Phải là số nguyên" : "";
}

export function WasteModal({ year, month, row, others, author, onClose, onDelete, onSaved }: WasteModalProps) {
  const [draft] = useState(() => {
    const d = readDraft();
    return d?.year === year && d.month === month ? d : null;
  });
  const [text, setText] = useState<Record<FieldKey, string>>(
    () => draft?.values ?? (Object.fromEntries(FIELDS.map((f) => [f.key, toInput(row ? row.values[f.key] : null)])) as Record<FieldKey, string>),
  );
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const change = (key: FieldKey, value: string) => {
    const next = { ...text, [key]: value };
    setText(next);
    setConfirming(false);
    writeDraft({ year, month, values: next });
  };
  const warningOf = (f: Field) => (fieldError(f, text[f.key]) ? "" : unusual(f, parse(text[f.key]) ?? 0, others));

  const save = async () => {
    const bad = FIELDS.find((f) => fieldError(f, text[f.key]));
    if (bad) return setError(`${bad.label}: ${fieldError(bad, text[bad.key]).toLowerCase()}.`);
    if (!FIELDS.some((f) => text[f.key].trim())) return setError("Chưa nhập số liệu nào.");
    setError("");
    if (!confirming && FIELDS.some(warningOf)) return setConfirming(true);

    setBusy(true);
    try {
      const nam = String(year);
      const thang = String(month);
      const now = new Date().toISOString();
      const values = { ...amounts((key) => parse(text[key]) ?? 0), updatedAt: now, updatedBy: author };

      // Người khác có thể vừa nhập tháng này: sửa bản đó thay vì tạo bản trùng
      const found = await supabase.from(WASTE_TABLE).select("id").eq("nam", nam).eq("thang", thang);
      if (found.error) throw found.error;
      const id = row?.id ?? found.data[0]?.id;
      const { data, error: err } = await (id
        ? supabase.from(WASTE_TABLE).update(values).eq("id", id)
        : supabase.from(WASTE_TABLE).upsert({ ...values, id: `ct-${nam}-${thang}`, nam, thang, createdAt: now, createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      clearDraft();
      onSaved(toWasteRow(data[0]));
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Số liệu chất thải tháng ${month}/${year}`} width={680} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          {row && <button type="button" className="btn btn-danger" style={{ marginRight: "auto" }} onClick={() => onDelete(row)}>Xoá</button>}
          <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
          <button className="btn btn-accent" disabled={busy}>
            {busy ? "Đang lưu..." : confirming ? "Đã kiểm tra, vẫn lưu" : "Lưu"}
          </button>
        </>
      }
    >
      {draft && <p className={styles.hint}>Đã mở lại số liệu bạn nhập dở lần trước.</p>}
      <p className="muted" style={{ marginBottom: 14 }}>
        Dấu phẩy là số lẻ, dấu chấm là hàng nghìn: 12,5 hoặc 68.970. Ô trống tính là 0.
      </p>
      {GROUPS.map((group) => (
        <fieldset key={group} className={styles.group}>
          <legend>{group}</legend>
          {FIELDS.filter((f) => f.group === group).map((f) => {
            const invalid = fieldError(f, text[f.key]);
            const warning = warningOf(f);
            const n = parse(text[f.key]);
            return (
              <label key={f.key} className={styles.input}>
                {f.label} ({f.unit})
                <input
                  className="inp" inputMode="decimal" autoComplete="off" placeholder="0" aria-invalid={!!invalid}
                  value={text[f.key]} onChange={(e) => change(f.key, e.target.value)}
                />
                <small className={invalid ? styles.bad : warning ? styles.warn : undefined}>
                  {invalid || (n ? `= ${vn(n)} ${f.unit}` : "")}
                  {warning && `${n ? ". " : ""}${warning}`}
                </small>
              </label>
            );
          })}
        </fieldset>
      ))}
      {row?.updatedAt && (
        <p className="muted">Sửa lần cuối: {formatDateTime(row.updatedAt)}{row.updatedBy && ` · bởi ${row.updatedBy}`}</p>
      )}
      {confirming && (
        <div className={styles.confirm} role="alert">
          <b>Có số khác hẳn các tháng khác, bạn kiểm tra lại trước khi lưu:</b>
          <ul>{FIELDS.filter(warningOf).map((f) => <li key={f.key}>{f.label}: {warningOf(f)}</li>)}</ul>
        </div>
      )}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
