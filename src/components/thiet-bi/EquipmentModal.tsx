"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
import { storedNumber, toInput, typedNumber } from "@/lib/number";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, Select, Tick } from "../Modal";
import { LIFT_TYPES, nextDate, toEquipment, toRow, type Equipment, type FieldSpec, type Kind } from "./equipment";
import styles from "./EquipmentPage.module.css";

interface EquipmentModalProps {
  kind: Kind;
  units: Map<string, string>;
  row?: Equipment;
  defaults: Pick<Equipment, "section" | "type">;
  author: string;
  /** Thứ tự xếp cuối của một đơn vị */
  orderIn: (section: string) => number;
  onClose: () => void;
  onSaved: (row: Equipment, isNew: boolean) => void;
}

function toForm(kind: Kind, row?: Equipment): Record<string, string> {
  return Object.fromEntries(kind.fields.map((f) => {
    const raw = row?.values[f.key] ?? "";
    const n = f.kind === "number" ? storedNumber(raw) : null;
    return [f.key, n === null ? raw : toInput(n)];
  }));
}

function fieldError(f: FieldSpec, raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (f.kind === "number" && typedNumber(v) === null) return `${f.label}: không phải số hợp lệ.`;
  if (f.kind === "year" && !/^(19|20)\d\d$/.test(v)) return `${f.label}: nhập đủ 4 chữ số.`;
  return "";
}

export function EquipmentModal({ kind, units, row, defaults, author, orderIn, onClose, onSaved }: EquipmentModalProps) {
  const lifting = kind.page === "thiet-bi-nang";
  const [section, setSection] = useState(row?.section ?? defaults.section);
  const [type, setType] = useState(row?.type ?? defaults.type);
  const [text, setText] = useState(() => toForm(kind, row));
  const [corrosive, setCorrosive] = useState(row?.corrosive ?? false);
  const [flammable, setFlammable] = useState(row?.flammable ?? false);
  const [note, setNote] = useState(row?.note ?? "");
  const [last, setLast] = useState(row?.last ?? "");
  const [manual, setManual] = useState(row?.manual ?? false);
  const [next, setNext] = useState(row?.next ?? "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const auto = nextDate(kind, { last, values: text, corrosive, flammable });

  const save = async () => {
    if (!section) return setError("Chọn đơn vị quản lý.");
    if (!text.ten_thiet_bi.trim()) return setError("Nhập tên thiết bị.");
    const bad = kind.fields.map((f) => fieldError(f, text[f.key])).find(Boolean);
    if (bad) return setError(bad);
    if (manual && !next) return setError("Nhập ngày tiếp theo, hoặc bỏ chọn tự nhập.");
    if (manual && last && next <= last) return setError("Ngày tiếp theo phải sau ngày gần nhất.");
    setError("");
    const values = Object.fromEntries(kind.fields.map((f) => {
      const v = text[f.key].trim();
      return [f.key, f.kind === "number" && v ? String(typedNumber(v)) : v];
    }));
    if (lifting && !confirming && Number(values.tai_trong_lv) > Number(values.tai_trong_tk) && values.tai_trong_tk) return setConfirming(true);

    setBusy(true);
    try {
      const record = toRow(kind, {
        id: row?.id ?? "", section, order: row?.section === section ? row.order : orderIn(section),
        type, corrosive, flammable, note: note.trim(), last, next: manual ? next : auto, manual, values,
      });
      const table = supabase.from(kind.table);
      const saved = unwrap(await (row
        ? table.update(record).eq("id", row.id).select()
        : table.insert({ ...record, id: crypto.randomUUID(), createdBy: author, createdAt: record.updatedAt }).select()));
      if (!saved.length) throw new Error(ROW_GONE);
      onSaved(toEquipment(kind, saved[0]), !row);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${row ? "Sửa" : "Thêm"} ${kind.title.toLowerCase()}`} width={640} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : confirming ? "Số đúng, vẫn lưu" : "Lưu"}</button>
        </>
      }
    >
      <div className={styles.grid}>
        <Select label="Đơn vị quản lý *" value={section} onChange={setSection} options={Object.fromEntries(units)} />
        {lifting && (
          <Select label="Loại thiết bị" value={type} onChange={setType} options={Object.fromEntries([...new Set([...LIFT_TYPES, type])].filter(Boolean).map((t) => [t, t]))} />
        )}
        {kind.fields.map((f) => (
          <Field
            key={f.key} label={f.key === "ten_thiet_bi" ? `${f.label} *` : f.label} value={text[f.key]}
            onChange={(v) => { setText({ ...text, [f.key]: v }); setConfirming(false); }}
          />
        ))}
        <DateField label={`Ngày ${kind.check} gần nhất`} defaultValue={last} onChange={setLast} />
      </div>
      {!lifting && (
        <>
          <Tick label="Môi chất ăn mòn kim loại" checked={corrosive} onChange={setCorrosive} />
          <Tick label="Môi chất cháy nổ" checked={flammable} onChange={setFlammable} />
        </>
      )}
      <p className={styles.auto}>
        Ngày {kind.check} tiếp theo hệ thống tính: <b>{auto ? formatDate(auto) : lifting ? "cần ngày gần nhất" : "cần ngày gần nhất và năm vận hành"}</b>
      </p>
      <Tick label="Tự nhập ngày tiếp theo khác với ngày hệ thống tính" checked={manual} onChange={(v) => { setManual(v); if (v && !next) setNext(auto); }} />
      {manual && <DateField label={`Ngày ${kind.check} tiếp theo`} defaultValue={next} onChange={setNext} />}
      <Field label="Ghi chú" value={note} onChange={setNote} />
      {confirming && <p className={styles.warning} role="alert">Tải trọng làm việc đang lớn hơn tải trọng thiết kế. Kiểm tra lại, đúng thì bấm lưu lần nữa.</p>}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
