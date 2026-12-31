"use client";

import { Check, ChevronRight, Clock } from "lucide-react";
import { useState } from "react";
import { formatDate } from "@/lib/format";
import table from "../dataTable.module.css";
import { formatMoment, isLate, SEVERITIES, TYPES, type Incident, type Otm } from "./incident";
import styles from "./IncidentPage.module.css";

interface IncidentCardProps {
  incident: Incident;
  today: string;
  open: boolean;
  editable: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCompleteOtm: (otm: Otm) => Promise<void>;
}

export function IncidentCard({ incident: r, today, open, editable, onToggle, onEdit, onDelete, onCompleteOtm }: IncidentCardProps) {
  const accident = r.loai === "tai_nan_lao_dong";
  const severity = accident ? SEVERITIES[r.mucDo ?? ""] : undefined;
  const late = r.otms.filter((o) => isLate(o, today)).length;
  const counts = [
    accident && r.nanNhan.length > 0 && `${r.nanNhan.length} nạn nhân`,
    r.otms.length > 0 && `${r.otms.length} OTM`,
  ].filter(Boolean);

  return (
    <article id={`vu-${r.id}`} className={`${styles.card} ${accident ? styles.accident : styles.technical}`}>
      <div className={styles.cardHead}>
        <button className={styles.toggle} aria-expanded={open} onClick={onToggle}>
          <ChevronRight size={18} className={open ? styles.caretOpen : styles.caret} />
          <span>
            <b>{r.ten || "(Chưa đặt tên)"}</b>
            <span className={styles.meta}>
              <span className={`badge ${TYPES[r.loai]?.badge ?? "badge-gray"}`}>{TYPES[r.loai]?.label ?? r.loai}</span>
              {severity && <span className={`badge ${severity.badge}`}>Mức độ: {severity.label}</span>}
              {late > 0 && <span className="badge badge-red">{late} OTM trễ hạn</span>}
              <span className={styles.time}><Clock size={13} /> {formatMoment(r.thoiGian)}</span>
              {counts.length > 0 && <span className={styles.time}>{counts.join(" · ")}</span>}
            </span>
          </span>
        </button>
        {editable && (
          <div className={table.actions}>
            <button className="btn btn-ghost btn-sm" onClick={onEdit}>Sửa</button>
            <button className="btn btn-danger btn-sm" onClick={onDelete}>Xoá</button>
          </div>
        )}
      </div>

      {open && (
        <div className={styles.cardBody}>
          {r.moTa && <p className={table.lines}>{r.moTa}</p>}

          {r.nanNhan.length > 0 && (
            <>
              <h4>Nạn nhân</h4>
              <div className={`table-wrap ${table.list}`}>
                <table>
                  <thead>
                    <tr><th>Họ và tên</th><th>Giới tính</th><th>Ngày sinh</th><th>Chức danh</th><th>Vào làm VSP</th></tr>
                  </thead>
                  <tbody>
                    {r.nanNhan.map((v, i) => (
                      <tr key={i}>
                        <td className={table.name}>{v.hoTen || "—"}</td>
                        <td data-label="Giới tính">{v.gioiTinh || "—"}</td>
                        <td data-label="Ngày sinh">{formatDate(v.ngaySinh)}</td>
                        <td data-label="Chức danh">{v.chucDanh || "—"}</td>
                        <td data-label="Vào làm VSP">{formatDate(v.ngayVaoLam)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {r.otms.length > 0 && (
            <>
              <h4>OTM liên quan XNDV</h4>
              <div className={`table-wrap ${table.list}`}>
                <table>
                  <thead>
                    <tr><th>Nội dung</th><th style={{ width: 120 }}>Thời hạn</th><th style={{ width: 150 }}>Tình trạng</th>{editable && <th style={{ width: 150 }} />}</tr>
                  </thead>
                  <tbody>
                    {r.otms.map((o, i) => (
                      <OtmRow key={i} otm={o} today={today} editable={editable} onComplete={() => onCompleteOtm(o)} />
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {!r.moTa && !r.nanNhan.length && !r.otms.length && <p className="muted">Không có thông tin chi tiết bổ sung.</p>}
        </div>
      )}
    </article>
  );
}

function OtmRow({ otm, today, editable, onComplete }: { otm: Otm; today: string; editable: boolean; onComplete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const done = otm.tinhTrang === "da_hoan_thanh";
  const [label, badge] = done
    ? ["Đã hoàn thành", "badge-green"]
    : isLate(otm, today) ? ["Trễ hạn", "badge-red"] : ["Đang thực hiện", "badge-orange"];

  const complete = async () => {
    setBusy(true);
    await onComplete();
    setBusy(false);
  };

  return (
    <tr>
      <td className={table.lines}>{otm.noiDung}</td>
      <td data-label="Thời hạn">{formatDate(otm.thoiHan)}</td>
      <td><span className={`badge ${badge}`}>{label}</span></td>
      {editable && (
        <td>
          {!done && (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void complete()}>
              <Check size={14} /> {busy ? "Đang lưu..." : "Hoàn thành"}
            </button>
          )}
        </td>
      )}
    </tr>
  );
}
