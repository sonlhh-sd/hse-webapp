"use client";

import { useId, useState } from "react";
import { formatDate, toIsoDate } from "@/lib/format";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, Select, TextArea } from "../Modal";
import { CONFIRM_TABLE, DEVICE_FAULT, FAULT_TABLE, LOCK_TABLE, lockId, OTHER, ranked, toFault, type Confirm, type Device, type Fault } from "./fire";
import styles from "./FirePage.module.css";

const MEASURES = ["Kiểm tra hiện trường", "Khởi động lại hệ thống", "Phối hợp với Đội BVVT tiếp tục giám sát hệ thống"];

interface FaultModalProps {
  device: Device;
  fault?: Fault;
  month: number;
  year: number;
  /** Các lỗi cũ của cùng hệ thống, để gợi ý */
  history: Fault[];
  confirm?: Confirm;
  author: string;
  onClose: () => void;
  onSaved: (fault: Fault, isNew: boolean) => void;
}

export function FaultModal({ device, fault, month, year, history, confirm, author, onClose, onSaved }: FaultModalProps) {
  const id = useId();
  const [part, setPart] = useState(fault?.part ?? "");
  const [place, setPlace] = useState(fault?.place ?? "");
  const [guess, setGuess] = useState(""); // vị trí do hệ thống điền giúp
  const [type, setType] = useState(fault?.type === OTHER ? OTHER : DEVICE_FAULT);
  const [custom, setCustom] = useState(fault?.custom ?? "");
  const [date, setDate] = useState(fault?.date ?? "");
  const [measure, setMeasure] = useState(fault?.measure ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const key = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const changePart = (v: string) => {
    setPart(v);
    if (place && place !== guess) return;
    // Thiết bị từng báo lỗi: điền sẵn vị trí hay dùng
    const known = v.trim() ? ranked(history.filter((f) => key(f.part) === key(v)).map((f) => f.place))[0] ?? "" : "";
    setPlace(known);
    setGuess(known);
  };

  const save = async () => {
    const today = toIsoDate(new Date());
    const monthEnd = toIsoDate(new Date(year, month, 0));
    const latest = today < monthEnd ? today : monthEnd;
    if (!part.trim()) return setError("Nhập tên thiết bị.");
    if (!place.trim()) return setError("Nhập vị trí thiết bị.");
    if (type === OTHER && !custom.trim()) return setError("Mô tả lỗi.");
    if (!date) return setError("Nhập ngày phát hiện.");
    if (date > latest) return setError(`Ngày phát hiện không được sau ${formatDate(latest)}.`);
    if (!measure.trim()) return setError("Nhập biện pháp khắc phục.");
    setError("");
    setBusy(true);
    try {
      const lock = unwrap(await supabase.from(LOCK_TABLE).select("id").eq("id", lockId(month, year)));
      if (lock.length) throw new Error(`tháng ${month}/${year} vừa được khoá sổ`);
      const now = new Date().toISOString();
      const values = {
        childDevice: part.trim(), devLocation: place.trim(), errType: type, errCustom: type === OTHER ? custom.trim() : "", detectDate: date, measure: measure.trim(),
      };
      const saved = unwrap(await (fault
        ? supabase.from(FAULT_TABLE).update({ ...values, updatedBy: author, updatedAt: now }).eq("id", fault.id).select()
        : supabase.from(FAULT_TABLE).insert({
            id: crypto.randomUUID(), deviceId: device.id, month: String(month), year: String(year), ...values, createdBy: author, createdAt: now,
          }).select()));
      if (!saved.length) throw new Error(ROW_GONE);
      // Đã có lỗi thì xác nhận "không có lỗi" không còn đúng
      if (!fault && confirm) unwrap(await supabase.from(CONFIRM_TABLE).delete().eq("id", confirm.id));
      onSaved(toFault(saved[0]), !fault);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${fault ? "Sửa" : "Nhập"} báo lỗi tháng ${month}/${year}`} width={600} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <p style={{ marginBottom: 14 }}><b>{device.name}</b>, {device.location}</p>
      <div className={styles.grid}>
        <Field label="Thiết bị *" value={part} onChange={changePart} placeholder="VD: SD 123" list={`${id}part`} autoFocus />
        <Field label="Vị trí *" value={place} onChange={setPlace} placeholder="VD: Kho A1" list={`${id}place`} />
        <Select label="Loại lỗi" value={type} onChange={setType} options={{ [DEVICE_FAULT]: DEVICE_FAULT, [OTHER]: OTHER }} />
        <DateField label="Ngày phát hiện *" defaultValue={date} onChange={setDate} />
      </div>
      <datalist id={`${id}part`}>{ranked(history.map((f) => f.part)).map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id={`${id}place`}>{ranked(history.map((f) => f.place)).map((v) => <option key={v} value={v} />)}</datalist>
      {type === OTHER && <Field label="Mô tả lỗi *" value={custom} onChange={setCustom} />}
      <TextArea label="Biện pháp khắc phục *" rows={2} value={measure} onChange={setMeasure} />
      <div className={styles.chips}>
        {MEASURES.map((m) => (
          <button key={m} type="button" className="btn btn-ghost btn-sm" disabled={measure.includes(m)} onClick={() => setMeasure(measure.trim() ? `${measure.trim().replace(/\.$/, "")}. ${m}` : m)}>{m}</button>
        ))}
      </div>
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
