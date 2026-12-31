"use client";

import { useState } from "react";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox } from "../Modal";
import { isFuture, PEOPLE_TABLE } from "./training";
import styles from "./TrainingPage.module.css";

interface BatchBarProps {
  ids: string[];
  onCancel: () => void;
  onSaved: (ids: string[], last: string) => void;
}

/** Đặt cùng một ngày huấn luyện cho nhiều người đã đánh dấu trong bảng */
export function BatchBar({ ids, onCancel, onSaved }: BatchBarProps) {
  const [last, setLast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!last) return setError("Nhập ngày huấn luyện.");
    if (isFuture(last)) return setError("Ngày huấn luyện không thể ở tương lai.");
    if (!ids.length) return setError("Đánh dấu ít nhất một người trong bảng bên dưới.");
    setError("");
    setBusy(true);
    let done = 0;
    try {
      // Chia nhóm để địa chỉ truy vấn không quá dài
      for (let i = 0; i < ids.length; i += 100) {
        done += unwrap(await supabase.from(PEOPLE_TABLE).update({ lastDate: last }).in("id", ids.slice(i, i + 100)).select("id")).length;
      }
      if (done < ids.length) throw new Error(`${ids.length - done} người không còn trong danh sách hoặc bạn không có quyền sửa`);
      onSaved(ids, last);
    } catch (e) {
      setError(`${done ? `Mới cập nhật ${done}/${ids.length} người` : "Chưa lưu được"}: ${errorMessage(e)}. Bấm lưu lại là an toàn.`);
      setBusy(false);
    }
  };

  return (
    <form className={`card ${styles.batch}`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <DateField label="Ngày huấn luyện của khoá" defaultValue="" onChange={setLast} />
      <p>Đánh dấu những người tham gia ở cột đầu của bảng. Đã chọn <b>{ids.length} người</b>.</p>
      <div>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Huỷ</button>{" "}
        <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : `Cập nhật ${ids.length} người`}</button>
      </div>
      <ErrorBox>{error}</ErrorBox>
    </form>
  );
}
