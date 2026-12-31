"use client";

import { Plus } from "lucide-react";
import { DateField } from "../DateField";
import { Field, Select, TextArea, Tick } from "../Modal";
import { EMPTY_VIOLATION, FIX_TEXT, VIOLATION_TYPES, type FixState, type Violation } from "./inspection";
import styles from "./InspectionPage.module.css";

/** Vi phạm đang nhập, có khoá riêng để bỏ dòng giữa không làm lẫn ô nhập */
export type Draft = Violation & { key: string };
export const toDraft = (v: Violation = EMPTY_VIOLATION): Draft => ({ ...v, key: crypto.randomUUID() });

interface ViolationEditorProps {
  items: Draft[];
  /** Cấp 1, 2: ít trường hơn nhưng bắt buộc nhập đủ */
  monthly: boolean;
  onChange: (items: Draft[]) => void;
}

/** Lỗi nhập đầu tiên, hoặc "" */
export function violationError(items: Violation[], monthly: boolean): string {
  for (const [i, v] of items.entries()) {
    const at = `Vi phạm ${i + 1}`;
    if (!v.content.trim()) return `${at}: nhập nội dung.`;
    if (monthly) {
      if (!v.place.trim()) return `${at}: nhập vị trí.`;
      if (!v.remedy.trim()) return `${at}: nhập biện pháp khắc phục.`;
      if (!v.state) return `${at}: chọn tình trạng khắc phục.`;
      if (!v.types.length) return `${at}: chọn ít nhất một phân loại.`;
    } else if (v.state === "done" && !v.report.trim()) return `${at}: đã hoàn thành thì cần nhập báo cáo kết quả.`;
  }
  return "";
}

export function ViolationEditor({ items, monthly, onChange }: ViolationEditorProps) {
  const mark = monthly ? " *" : "";
  return (
    <>
      <h4 className={styles.section}>Vi phạm / ghi nhận ({items.length})</h4>
      {!items.length && <p className="muted">Không có vi phạm nào. Có thì bấm “Thêm vi phạm”.</p>}
      {items.map((v, i) => {
        const set = (patch: Partial<Violation>) => onChange(items.map((x) => (x.key === v.key ? { ...x, ...patch } : x)));
        return (
          <fieldset key={v.key} className={styles.violation}>
            <legend>Vi phạm {i + 1}</legend>
            <TextArea label="Nội dung *" rows={2} value={v.content} onChange={(content) => set({ content })} />
            <div className={styles.two}>
              <Field label={`Vị trí${mark}`} value={v.place} onChange={(place) => set({ place })} />
              {!monthly && <Field label="Cơ sở viện dẫn" value={v.basis} onChange={(basis) => set({ basis })} placeholder="Quy định, TCVN..." />}
              <Field label={`Biện pháp khắc phục${mark}`} value={v.remedy} onChange={(remedy) => set({ remedy })} />
              <Select
                label={`Tình trạng khắc phục${mark}`} value={v.state} onChange={(s) => set({ state: s as FixState })}
                placeholder="-- Chọn --" options={{ doing: FIX_TEXT.doing, done: FIX_TEXT.done }}
              />
              {!monthly && !v.regular && <DateField label="Thời hạn khắc phục" defaultValue={v.deadline} onChange={(deadline) => set({ deadline })} />}
            </div>
            {!monthly && <Tick label="Khắc phục thường xuyên, không có thời hạn" checked={v.regular} onChange={(regular) => set({ regular, deadline: "" })} />}
            {!monthly && v.state === "done" && <TextArea label="Báo cáo kết quả *" rows={2} value={v.report} onChange={(report) => set({ report })} />}
            <div className={styles.types}>
              <span>Phân loại{mark}</span>
              {[...new Set([...VIOLATION_TYPES, ...v.types])].map((t) => (
                <label key={t}>
                  <input type="checkbox" checked={v.types.includes(t)} onChange={() => set({ types: v.types.includes(t) ? v.types.filter((x) => x !== t) : [...v.types, t] })} /> {t}
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => onChange(items.filter((x) => x.key !== v.key))}>Bỏ vi phạm này</button>
          </fieldset>
        );
      })}
      <button type="button" className="btn btn-ghost btn-sm" style={{ margin: "8px 0 14px" }} onClick={() => onChange([...items, toDraft()])}><Plus size={14} /> Thêm vi phạm</button>
    </>
  );
}
