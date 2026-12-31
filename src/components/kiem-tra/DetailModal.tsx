"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { errorMessage } from "@/lib/supabase";
import type { UnitNames } from "@/lib/units";
import { ErrorBox, Modal } from "../Modal";
import { FIX_TEXT, isMonthly, levelText, placeText, ROLES, timeText, type Inspection } from "./inspection";
import styles from "./InspectionPage.module.css";

interface DetailModalProps {
  row: Inspection;
  names: UnitNames;
  /** Họ tên người nhập */
  author: string;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function DetailModal({ row, names, author, onClose, onEdit, onDelete }: DetailModalProps) {
  const [error, setError] = useState("");
  const monthly = isMonthly(row.level);

  const exportWord = async () => {
    setError("");
    try {
      const { downloadWord } = await import("./word");
      await downloadWord(row, names, author);
    } catch (e) {
      setError(`Không xuất được Word: ${errorMessage(e)}`);
    }
  };

  return (
    <Modal
      title={`Kiểm tra: ${levelText(row)}`} width={760} onClose={onClose} onSubmit={onClose}
      footer={
        <>
          {onDelete && <button type="button" className="btn btn-danger" onClick={onDelete}>Xoá</button>}
          {onEdit && <button type="button" className="btn btn-ghost" onClick={onEdit}>Sửa</button>}
          <button type="button" className="btn btn-ghost" onClick={() => void exportWord()}><FileText size={16} /> Xuất Word</button>
          <button className="btn">Đóng</button>
        </>
      }
    >
      <dl className={styles.facts}>
        <div><dt>{monthly ? "Tháng" : "Ngày kiểm tra"}</dt><dd>{timeText(row)}</dd></div>
        <div><dt>{monthly ? "Đơn vị" : "Nơi kiểm tra"}</dt><dd>{placeText(row, names)}</dd></div>
        {monthly && <div><dt>Số lần kiểm tra</dt><dd>{row.times}</dd></div>}
        <div><dt>Số vi phạm</dt><dd>{row.violations.length}</dd></div>
      </dl>
      {row.team.length > 0 && (
        <>
          <h4 className={styles.section}>Đoàn kiểm tra</h4>
          <ol className={styles.team}>{row.team.map((m, i) => <li key={i}><b>{m.name}</b>, {m.title} ({ROLES[m.role] ?? "chưa ghi vai trò"})</li>)}</ol>
        </>
      )}
      <h4 className={styles.section}>Vi phạm / ghi nhận</h4>
      {!row.violations.length && <p className="muted">Không có vi phạm nào.</p>}
      {row.violations.map((v, i) => (
        <div key={i} className={styles.violation}>
          <b>{i + 1}. {v.content}</b>
          <dl>
            <div><dt>Vị trí</dt><dd>{v.place || "—"}</dd></div>
            {v.basis && <div><dt>Cơ sở viện dẫn</dt><dd>{v.basis}</dd></div>}
            <div><dt>Biện pháp</dt><dd>{v.remedy || "—"}</dd></div>
            {!monthly && <div><dt>Thời hạn</dt><dd>{v.regular ? "Thường xuyên" : formatDate(v.deadline)}</dd></div>}
            <div><dt>Tình trạng</dt><dd><span className={`badge ${v.state === "done" ? "badge-green" : v.state ? "badge-orange" : "badge-gray"}`}>{FIX_TEXT[v.state]}</span></dd></div>
            {v.report && <div><dt>Báo cáo kết quả</dt><dd>{v.report}</dd></div>}
            <div><dt>Phân loại</dt><dd>{v.types.join(", ") || "—"}</dd></div>
          </dl>
        </div>
      ))}
      <p className="muted">Nhập bởi {author}{row.createdAt && ` · ${formatDateTime(row.createdAt)}`}</p>
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
