"use client";

import { useCallback, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { hoursAnchor, hoursByMonth, monthIndexOf, monthLabel, parseHours } from "@/lib/kpi";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { ErrorBox, Field, Modal } from "../Modal";
import { formatMoment, HOURS_TABLE, type HoursRecord, type Incident } from "./incident";
import styles from "./IncidentPage.module.css";

interface HoursSectionProps {
  incidents: Incident[];
  hours: HoursRecord[];
  author: string;
  editable: boolean;
  onSaved: (row: HoursRecord, label: string) => void;
}

const vn = (n: number) => n.toLocaleString("vi-VN");

export function HoursSection({ incidents, hours, author, editable, onSaved }: HoursSectionProps) {
  const [editing, setEditing] = useState<number | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const anchor = hoursAnchor(incidents);
  const current = monthIndexOf(new Date());
  const byMonth = hoursByMonth(hours);
  const months = anchor ? Array.from({ length: Math.max(0, current - anchor.start + 1) }, (_, k) => current - k) : [];
  const valueOf = (i: number) => parseHours(byMonth.get(i)?.gio_cong);
  const sum = (list: number[]) => list.reduce((t, i) => t + (valueOf(i) ?? 0), 0);
  const years = [...new Set(months.map((i) => Math.floor(i / 12)))];
  const count = (loai: Incident["loai"]) => incidents.filter((r) => r.loai === loai).length;

  return (
    <>
      <h2 className={styles.heading}>Giờ công lao động an toàn</h2>
      <div className={styles.stats}>
        <div className={styles.hero}>
          <span>Tổng giờ công lao động an toàn</span>
          <b>{vn(sum(months))} <small>giờ</small></b>
          <span>
            {anchor
              ? `Tính từ ${monthLabel(anchor.start)}, sau vụ “${anchor.accident.ten ?? ""}” (${formatMoment(anchor.accident.thoiGian)})`
              : "Chưa ghi nhận tai nạn lao động nên chưa xác định được mốc tính."}
          </span>
        </div>
        <div className={styles.stat}><b>{count("tai_nan_lao_dong")}</b>vụ tai nạn lao động</div>
        <div className={styles.stat}><b>{count("su_co_ky_thuat")}</b>sự cố kỹ thuật nghiêm trọng</div>
      </div>

      {years.map((y) => {
        const list = months.filter((i) => Math.floor(i / 12) === y);
        const missing = list.filter((i) => i < current && valueOf(i) === null).length;
        return (
          <details key={y} className={styles.year}>
            <summary>
              Năm {y}
              {missing > 0 && <span className="badge badge-orange">{missing} tháng chưa nhập</span>}
              <b>{vn(sum(list))} giờ</b>
            </summary>
            <table>
              <tbody>
                {list.map((i) => {
                  const value = valueOf(i);
                  return (
                    <tr key={i}>
                      <td>{monthLabel(i)}</td>
                      <td className={styles.hours}>{value === null ? <span className="muted">chưa nhập</span> : vn(value)}</td>
                      {editable && (
                        <td className={styles.hours}>
                          <button className={`btn btn-sm ${value === null ? "btn-primary" : "btn-ghost"}`} onClick={() => setEditing(i)}>
                            {value === null ? "Nhập" : "Sửa"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </details>
        );
      })}

      {editing !== null && (
        <HoursModal
          month={editing} row={byMonth.get(editing)} author={author} onClose={close}
          onSaved={(saved) => {
            onSaved(saved, monthLabel(editing));
            close();
          }}
        />
      )}
    </>
  );
}

interface HoursModalProps {
  month: number;
  row?: HoursRecord;
  author: string;
  onClose: () => void;
  onSaved: (row: HoursRecord) => void;
}

function HoursModal({ month, row, author, onClose, onSaved }: HoursModalProps) {
  const [value, setValue] = useState(() => String(row?.gio_cong ?? "").replace(".", ","));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parseHours(value);

  const save = async () => {
    if (parsed === null) return setError("Vui lòng nhập số giờ, ví dụ 56842 hoặc 56842,5.");
    setError("");
    setBusy(true);
    try {
      const nam = String(Math.floor(month / 12));
      const thang = String((month % 12) + 1);
      const now = new Date().toISOString();
      const values = { gio_cong: String(parsed), updatedAt: now, updatedBy: author };

      // Người khác có thể vừa nhập tháng này: sửa bản đó thay vì tạo bản trùng
      const found = await supabase.from(HOURS_TABLE).select("id").eq("nam", nam).eq("thang", thang);
      if (found.error) throw found.error;
      const id = row?.id ?? found.data[0]?.id;
      const { data, error: err } = await (id
        ? supabase.from(HOURS_TABLE).update(values).eq("id", id)
        : supabase.from(HOURS_TABLE).upsert({ ...values, id: `gc-${nam}-${thang}`, nam, thang, createdAt: now, createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onSaved(data[0] as HoursRecord);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Giờ công an toàn – ${monthLabel(month)}`} width={420} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <Field label="Số giờ công lao động an toàn" value={value} onChange={setValue} placeholder="VD: 56842,5" autoComplete="off" autoFocus />
      {parsed !== null && <p className="muted">Sẽ lưu: <b>{vn(parsed)}</b> giờ</p>}
      {row?.updatedAt && (
        <p className="muted">Sửa lần cuối: {formatDateTime(row.updatedAt)}{row.updatedBy && ` · bởi ${row.updatedBy}`}</p>
      )}
    </Modal>
  );
}
