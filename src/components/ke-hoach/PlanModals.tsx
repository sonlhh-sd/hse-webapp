"use client";

import { useState } from "react";
import { formatDate, formatDateTime, toIsoDate } from "@/lib/format";
import { parseDate, planStatus } from "@/lib/kpi";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import type { UnitNames } from "@/lib/units";
import { DateField } from "../DateField";
import { ErrorBox, Modal, TextArea } from "../Modal";
import { DONE, nextOccurrence, PLAN_TABLE, scheduleText, startOfToday, timingOf, toPlan, type Plan } from "./plan";
import styles from "./PlanPage.module.css";

interface PlanDetailModalProps {
  plan: Plan;
  names: UnitNames;
  today: Date;
  editable: boolean;
  onClose: () => void;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
}

export function PlanDetailModal({ plan: p, names, today, editable, onClose, onEdit, onComplete, onDelete }: PlanDetailModalProps) {
  const once = p.loai === "mot_lan";
  const done = p.status === DONE;
  const next = once ? null : nextOccurrence(p, today);
  const rows: Array<[string, string]> = [
    ...(once
      ? ([
          ["Tình trạng", [planStatus(p, today), timingOf(p, today).label].filter(Boolean).join(" · ")],
          ["Bắt đầu", formatDate(p.start)],
          ["Hạn hoàn thành", formatDate(p.end)],
        ] as Array<[string, string]>)
      : ([
          ["Lịch thực hiện", scheduleText(p)],
          ["Kỳ tới", next ? next.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"],
        ] as Array<[string, string]>)),
    ["Chủ trì", names.label(p.chuTri)],
    ["Phối hợp", p.phoiHop.map(names.label).join(", ")],
    ["Cơ sở", p.coSo],
    ["Ghi chú", p.ghiChu],
  ];

  return (
    <Modal
      title={once ? "Chi tiết công việc" : "Chi tiết công việc định kỳ"} width={560} onClose={onClose} onSubmit={onClose}
      footer={
        <>
          {editable && (
            <>
              <button type="button" className="btn btn-danger" style={{ marginRight: "auto" }} onClick={onDelete}>Xoá</button>
              <button type="button" className="btn btn-ghost" onClick={onEdit}>Sửa</button>
              {once && !done && <button type="button" className="btn btn-ghost" onClick={onComplete}>Hoàn thành</button>}
            </>
          )}
          <button className="btn">Đóng</button>
        </>
      }
    >
      <p className={styles.detailName}>{p.name}</p>
      <dl className={styles.detail}>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
        ))}
      </dl>
      {done && (
        <div className={styles.report}>
          <b>Báo cáo hoàn thành · {formatDate(p.completionDate)}</b>
          <p>{p.completionReport || "Chưa có nội dung."}</p>
        </div>
      )}
      {p.updatedAt && (
        <p className="muted">Sửa lần cuối: {formatDateTime(p.updatedAt)}{p.updatedBy && ` · bởi ${p.updatedBy}`}</p>
      )}
    </Modal>
  );
}

/** Lỗi của phần báo cáo hoàn thành, "" nếu hợp lệ. */
export function completionError(date: string, report: string): string {
  const d = parseDate(date);
  if (!d) return "Vui lòng chọn ngày hoàn thành.";
  if (d > startOfToday()) return "Ngày hoàn thành không được sau hôm nay.";
  return report.trim() ? "" : "Vui lòng nhập báo cáo hoàn thành.";
}

interface CompleteModalProps {
  plan: Plan;
  author: string;
  onClose: () => void;
  onSaved: (plan: Plan) => void;
}

export function CompleteModal({ plan, author, onClose, onSaved }: CompleteModalProps) {
  const [date, setDate] = useState(() => toIsoDate(new Date().toISOString()));
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const invalid = completionError(date, text);
    if (invalid) return setError(invalid);
    setError("");
    setBusy(true);
    try {
      const { data, error: err } = await supabase
        .from(PLAN_TABLE)
        .update({ status: DONE, completionDate: date, completionReport: text.trim(), updatedAt: new Date().toISOString(), updatedBy: author })
        .eq("id", plan.id)
        .select();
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
      title="Báo cáo hoàn thành" width={480} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Xác nhận hoàn thành"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <p className={styles.detailName}>{plan.name}</p>
      <DateField label="Ngày hoàn thành *" defaultValue={date} onChange={setDate} />
      <TextArea label="Báo cáo hoàn thành *" value={text} onChange={setText} rows={4} placeholder="Mô tả kết quả thực hiện..." />
    </Modal>
  );
}
