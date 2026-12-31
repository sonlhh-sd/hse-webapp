"use client";

import { useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { ErrorBox, Field, Modal } from "../Modal";
import { DEVICE_TABLE, toDevice, type Device } from "./fire";

interface DeviceModalProps {
  device?: Device;
  author: string;
  onClose: () => void;
  onSaved: (device: Device, isNew: boolean) => void;
}

export function DeviceModal({ device, author, onClose, onSaved }: DeviceModalProps) {
  const [name, setName] = useState(device?.name ?? "");
  const [location, setLocation] = useState(device?.location ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim() || !location.trim()) return setError("Nhập tên hệ thống và vị trí lắp đặt.");
    setError("");
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const values = { name: name.trim(), location: location.trim() };
      const saved = unwrap(await (device
        ? supabase.from(DEVICE_TABLE).update({ ...values, updatedBy: author, updatedAt: now }).eq("id", device.id).select()
        : supabase.from(DEVICE_TABLE).insert({ id: crypto.randomUUID(), ...values, createdBy: author, createdAt: now }).select()));
      if (!saved.length) throw new Error(ROW_GONE);
      onSaved(toDevice(saved[0]), !device);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={device ? "Sửa hệ thống báo cháy" : "Thêm hệ thống báo cháy"} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <Field label="Tên hệ thống *" value={name} onChange={setName} placeholder="VD: Tủ báo cháy Secutron MR-2200" autoFocus />
      <Field label="Vị trí lắp đặt *" value={location} onChange={setLocation} placeholder="VD: Kho 1700, số 65/1 đường 30/4" />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
