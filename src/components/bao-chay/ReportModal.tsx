"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/supabase";
import { fetchUnits } from "@/lib/units";
import { ErrorBox, Field, Modal, TextArea } from "../Modal";
import type { Device, Fault } from "./fire";
import styles from "./FirePage.module.css";

interface ReportModalProps {
  month: number;
  year: number;
  devices: Device[];
  faults: Fault[];
  /** Hệ thống chưa có báo lỗi và chưa được xác nhận */
  pending: Device[];
  author: string;
  onClose: () => void;
}

export function ReportModal({ month, year, devices, faults, pending, author, onClose }: ReportModalProps) {
  const [newDevices, setNewDevices] = useState("");
  const [noSystem, setNoSystem] = useState("");
  const [preparedBy, setPreparedBy] = useState(author);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!preparedBy.trim()) return setError("Nhập tên người thực hiện.");
    setError("");
    setBusy(true);
    try {
      const [{ downloadReport }, units, logo] = await Promise.all([
        import("./report"),
        fetchUnits(),
        fetch("/assets/vsp_logo_bctd.jpeg").then((r) => {
          if (!r.ok) throw new Error("không tải được logo");
          return r.arrayBuffer();
        }),
      ]);
      await downloadReport({
        month, year, devices, faults, newDevices: newDevices.trim(), noSystem: noSystem.trim(), preparedBy: preparedBy.trim(), logo,
        department: units.find((u) => u.ma === "p_ky_thuat_vat_tu")?.ten ?? "Phòng Kỹ thuật - Vật tư",
      });
      onClose();
    } catch (e) {
      setError(`Chưa tạo được báo cáo: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Báo cáo tình trạng hệ thống báo cháy tháng ${month}/${year}`} width={600} keepOpen onClose={onClose} onSubmit={() => void create()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang tạo..." : "Tải file Word"}</button>
        </>
      }
    >
      <p style={{ marginBottom: 12 }}>Báo cáo gồm <b>{devices.length} hệ thống</b> và <b>{faults.length} lỗi</b> đã nhập trong tháng.</p>
      {pending.length > 0 && (
        <div className={styles.warning}>
          {pending.length} hệ thống chưa ai xác nhận, báo cáo sẽ ghi là “Không ghi nhận hư hỏng/báo lỗi”:
          <ul>{pending.map((d) => <li key={d.id}>{d.name}, {d.location}</li>)}</ul>
        </div>
      )}
      <TextArea label="Thiết bị mới lắp đặt, cải tạo chưa đưa vào hoạt động" rows={2} value={newDevices} onChange={setNewDevices} placeholder="Không có thì để trống" />
      <TextArea label="Công trình chưa được lắp hệ thống báo cháy tự động" rows={2} value={noSystem} onChange={setNoSystem} placeholder="Không có thì để trống" />
      <Field label="Người thực hiện *" value={preparedBy} onChange={setPreparedBy} />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
