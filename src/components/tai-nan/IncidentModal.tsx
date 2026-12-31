"use client";

import { Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatDateTime, toIsoDate } from "@/lib/format";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, TextArea } from "../Modal";
import {
  anchorChange, INCIDENT_TABLE, isoDay, SEVERITIES, toIncident, TYPES,
  type Incident, type IncidentType, type Otm, type Victim,
} from "./incident";
import styles from "./IncidentPage.module.css";

interface IncidentModalProps {
  author: string;
  all: Incident[];
  row?: Incident;
  onClose: () => void;
  onSaved: (row: Incident) => void;
}

/** Khoá tạm để React giữ đúng ô khi xoá một dòng ở giữa */
type Draft<T> = T & { key: string };
const draft = <T,>(v: T): Draft<T> => ({ ...v, key: crypto.randomUUID() });
const undraft = <T,>({ key: _key, ...v }: Draft<T>) => v;

const EMPTY_VICTIM: Victim = { hoTen: "", gioiTinh: "Nam", ngaySinh: "", chucDanh: "", ngayVaoLam: "" };
const EMPTY_OTM: Otm = { noiDung: "", thoiHan: "", tinhTrang: "dang_thuc_hien" };

export function IncidentModal({ author, all, row, onClose, onSaved }: IncidentModalProps) {
  const [ten, setTen] = useState(row?.ten ?? "");
  const [loai, setLoai] = useState<IncidentType>(row?.loai ?? "tai_nan_lao_dong");
  const [mucDo, setMucDo] = useState(row?.mucDo || "nhe");
  const [thoiGian, setThoiGian] = useState((row?.thoiGian ?? "").replace("T", " ").slice(0, 16));
  const [moTa, setMoTa] = useState(row?.moTa ?? "");
  const [victims, setVictims] = useState(() => (row?.nanNhan ?? []).map((v) => draft({ ...EMPTY_VICTIM, ...v })));
  const [otms, setOtms] = useState(() => (row?.otms ?? []).map((o) => draft({ ...EMPTY_OTM, ...o })));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const accident = loai === "tai_nan_lao_dong";
  const id = row?.id ?? "moi";
  const change = thoiGian
    ? anchorChange(all, [...all.filter((r) => r.id !== id), { ...(row ?? ({} as Incident)), id, loai, thoiGian }])
    : "";

  const save = async () => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    if (!ten.trim()) return setError("Vui lòng nhập tên tai nạn - sự cố.");
    if (!thoiGian) return setError("Vui lòng chọn thời gian xảy ra.");
    if (thoiGian > `${isoDay(now)} ${time}`) return setError("Thời gian xảy ra không được ở tương lai.");
    if (otms.some((o) => o.thoiHan && !o.noiDung.trim())) return setError("Có OTM ghi thời hạn nhưng chưa ghi nội dung.");
    setError("");
    setBusy(true);
    try {
      const values = {
        ten: ten.trim(), loai, thoiGian, moTa: moTa.trim() || null,
        mucDo: accident ? mucDo : null,
        nanNhan: accident ? victims.map(undraft).filter((v) => v.hoTen.trim() || v.ngaySinh || v.chucDanh.trim() || v.ngayVaoLam) : [],
        otms: otms.map(undraft).filter((o) => o.noiDung.trim()),
        updatedAt: now.toISOString(), updatedBy: author,
      };
      const table = supabase.from(INCIDENT_TABLE);
      const { data, error: err } = await (row
        ? table.update(values).eq("id", row.id)
        : table.insert({ ...values, id: crypto.randomUUID(), createdAt: now.toISOString(), createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onSaved(toIncident(data[0]));
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={row ? "Sửa tai nạn - sự cố" : "Ghi nhận tai nạn - sự cố"} width={720} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <Field label="Tên tai nạn - sự cố *" value={ten} onChange={setTen} placeholder="VD: Tai nạn rơi vật từ trên cao tại cầu cảng số 2" autoFocus />
      <div className={styles.grid}>
        <Choice label="Loại *" value={loai} onChange={(v) => setLoai(v as IncidentType)} options={TYPES} />
        {accident && <Choice label="Mức độ *" value={mucDo} onChange={setMucDo} options={SEVERITIES} />}
        <DateField label="Thời gian xảy ra *" time defaultValue={thoiGian} onChange={setThoiGian} />
      </div>
      {change && <div className={styles.warn} role="status">{change}</div>}
      <TextArea label="Mô tả diễn biến" value={moTa} onChange={setMoTa} rows={5} placeholder="Diễn biến sự việc, nguyên nhân, hậu quả..." />

      {accident && (
        <Section title="Nạn nhân" add="Thêm nạn nhân" onAdd={() => setVictims((old) => [...old, draft(EMPTY_VICTIM)])}>
          {victims.map((v) => {
            const set = (patch: Partial<Victim>) => setVictims((old) => old.map((x) => (x.key === v.key ? { ...x, ...patch } : x)));
            return (
              <Item key={v.key} label="Bỏ nạn nhân này" onRemove={() => setVictims((old) => old.filter((x) => x.key !== v.key))}>
                <Field label="Họ và tên" value={v.hoTen} onChange={(hoTen) => set({ hoTen })} />
                <Choice label="Giới tính" value={v.gioiTinh} onChange={(gioiTinh) => set({ gioiTinh })} options={{ Nam: { label: "Nam" }, Nữ: { label: "Nữ" } }} />
                <DateField label="Ngày sinh" defaultValue={toIsoDate(v.ngaySinh)} onChange={(ngaySinh) => set({ ngaySinh })} />
                <Field label="Chức danh" value={v.chucDanh} onChange={(chucDanh) => set({ chucDanh })} />
                <DateField label="Bắt đầu làm tại Vietsovpetro" defaultValue={toIsoDate(v.ngayVaoLam)} onChange={(ngayVaoLam) => set({ ngayVaoLam })} />
              </Item>
            );
          })}
        </Section>
      )}

      <Section title="OTM liên quan XNDV" add="Thêm OTM" onAdd={() => setOtms((old) => [...old, draft(EMPTY_OTM)])}>
        {otms.map((o) => {
          const set = (patch: Partial<Otm>) => setOtms((old) => old.map((x) => (x.key === o.key ? { ...x, ...patch } : x)));
          return (
            <Item key={o.key} label="Bỏ OTM này" onRemove={() => setOtms((old) => old.filter((x) => x.key !== o.key))}>
              <div className={styles.full}>
                <TextArea label="Nội dung" value={o.noiDung} onChange={(noiDung) => set({ noiDung })} rows={2} />
              </div>
              <DateField label="Thời hạn" defaultValue={toIsoDate(o.thoiHan)} onChange={(thoiHan) => set({ thoiHan })} />
              <Choice
                label="Tình trạng" value={o.tinhTrang} onChange={(v) => set({ tinhTrang: v as Otm["tinhTrang"] })}
                options={{ dang_thuc_hien: { label: "Đang thực hiện" }, da_hoan_thanh: { label: "Đã hoàn thành" } }}
              />
            </Item>
          );
        })}
      </Section>

      {row?.updatedAt && (
        <p className="muted">Sửa lần cuối: {formatDateTime(row.updatedAt)}{row.updatedBy && ` · bởi ${row.updatedBy}`}</p>
      )}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}

interface ChoiceProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Record<string, { label: string }>;
}

function Choice({ label, value, onChange, options }: ChoiceProps) {
  return (
    <div className="field">
      <label>
        {label}
        <select className="inp" style={{ marginTop: 6, width: "100%", fontWeight: 400 }} value={value} onChange={(e) => onChange(e.target.value)}>
          {Object.entries(options).map(([key, o]) => <option key={key} value={key}>{o.label}</option>)}
        </select>
      </label>
    </div>
  );
}

function Section({ title, add, onAdd, children }: { title: string; add: string; onAdd: () => void; children: ReactNode }) {
  return (
    <>
      <div className={styles.section}>
        <b>{title}</b>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAdd}><Plus size={14} /> {add}</button>
      </div>
      {children}
    </>
  );
}

function Item({ label, onRemove, children }: { label: string; onRemove: () => void; children: ReactNode }) {
  return (
    <div className={`${styles.grid} ${styles.item}`}>
      {children}
      <button type="button" className={styles.remove} title={label} aria-label={label} onClick={onRemove}><X size={15} /></button>
    </div>
  );
}
