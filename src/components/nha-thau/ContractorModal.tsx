"use client";

import { useState } from "react";
import { formatDateTime, toIsoDate } from "@/lib/format";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, TextArea } from "../Modal";
import { CONTRACTOR_TABLE, type Contractor } from "./contractor";

interface ContractorModalProps {
  author: string;
  row?: Contractor;
  onClose: () => void;
  onSaved: (row: Contractor) => void;
}

export function ContractorModal({ author, row, onClose, onSaved }: ContractorModalProps) {
  const [form, setForm] = useState({
    ten_nha_thau: row?.ten_nha_thau ?? "",
    khu_vuc: row?.khu_vuc ?? "",
    hang_muc: row?.hang_muc ?? "",
    lh_ho_ten: row?.lh_ho_ten ?? "",
    lh_chuc_danh: row?.lh_chuc_danh ?? "",
    lh_sdt: row?.lh_sdt ?? "",
    hd_bat_dau: toIsoDate(row?.hd_bat_dau),
    hd_ket_thuc: toIsoDate(row?.hd_ket_thuc),
    ghi_chu: row?.ghi_chu ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.ten_nha_thau.trim()) return setError("Vui lòng nhập tên nhà thầu.");
    if (!form.khu_vuc.trim()) return setError("Vui lòng nhập khu vực thuê.");
    if (form.hd_bat_dau && form.hd_ket_thuc && form.hd_ket_thuc < form.hd_bat_dau) {
      return setError("Ngày kết thúc hợp đồng không được trước ngày bắt đầu.");
    }
    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const values = {
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])),
        updatedAt: now,
        updatedBy: author,
      };
      const table = supabase.from(CONTRACTOR_TABLE);
      const { data, error: err } = await (row
        ? table.update(values).eq("id", row.id)
        : table.insert({ ...values, id: crypto.randomUUID(), createdAt: now, createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onSaved(data[0] as Contractor);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={row ? "Sửa nhà thầu" : "Thêm nhà thầu mới"} width={560} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <Field label="Tên nhà thầu *" value={form.ten_nha_thau} onChange={set("ten_nha_thau")} placeholder="VD: Công ty TNHH ABC" autoFocus />
      <Field label="Khu vực thuê *" value={form.khu_vuc} onChange={set("khu_vuc")} placeholder="VD: Kho trung tâm" />
      <TextArea label="Hạng mục thuê" value={form.hang_muc} onChange={set("hang_muc")} rows={3} placeholder="Mỗi hạng mục một dòng" />
      <Field label="Đầu mối liên hệ" value={form.lh_ho_ten} onChange={set("lh_ho_ten")} placeholder="Họ và tên" />
      <Field label="Chức danh" value={form.lh_chuc_danh} onChange={set("lh_chuc_danh")} />
      <Field label="Số điện thoại" type="tel" value={form.lh_sdt} onChange={set("lh_sdt")} placeholder="0901 234 567" />
      <DateField label="Ngày bắt đầu hợp đồng" defaultValue={form.hd_bat_dau} onChange={set("hd_bat_dau")} />
      <DateField label="Ngày kết thúc hợp đồng" defaultValue={form.hd_ket_thuc} onChange={set("hd_ket_thuc")} />
      <TextArea label="Ghi chú (khách cũng xem được)" value={form.ghi_chu} onChange={set("ghi_chu")} rows={2} />
      {row?.updatedAt && (
        <p className="muted">
          Sửa lần cuối: {formatDateTime(row.updatedAt)}{row.updatedBy && ` · bởi ${row.updatedBy}`}
        </p>
      )}
    </Modal>
  );
}
