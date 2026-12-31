"use client";

import { useRef, useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import type { UnitNames } from "@/lib/units";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal, Select } from "../Modal";
import { fold, isFuture, PEOPLE_TABLE, toPerson, type Course, type Person } from "./training";
import styles from "./TrainingPage.module.css";

interface PersonModalProps {
  course: Course;
  /** Mọi người của khoá, đã xếp thứ tự */
  people: Person[];
  units: string[];
  names: UnitNames;
  person?: Person;
  defaultUnit: string;
  onClose: () => void;
  /** Người vừa lưu đứng đầu, kèm những người bị đổi thứ tự */
  onSaved: (saved: Person[], isNew: boolean, again: boolean) => void;
}

export function PersonModal({ course, people, units, names, person, defaultUnit, onClose, onSaved }: PersonModalProps) {
  const [name, setName] = useState(person?.name ?? "");
  const [pid, setPid] = useState(person?.pid ?? "");
  const [title, setTitle] = useState(person?.title ?? "");
  const [unit, setUnit] = useState(person ? names.label(person.unit) : defaultUnit);
  const [subType, setSubType] = useState(person?.subType ?? "");
  const [last, setLast] = useState(person?.last ?? "");
  const [note, setNote] = useState(person?.note ?? "");
  const others = people.filter((p) => p.id !== person?.id && names.key(p.unit) === names.key(unit));
  const [after, setAfter] = useState(() => {
    const mates = person ? people.filter((p) => names.key(p.unit) === names.key(person.unit)) : [];
    return mates[mates.findIndex((p) => p.id === person?.id) - 1]?.id ?? "";
  });
  const [confirming, setConfirming] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const again = useRef(false);

  const change = (set: (v: string) => void) => (v: string) => {
    setConfirming("");
    set(v);
  };

  const save = async () => {
    const more = again.current;
    again.current = false;
    if (!name.trim() || !pid.trim() || !title.trim() || !unit || !last || (course.subTypes && !subType)) return setError("Điền đủ các ô có dấu *.");
    if (isFuture(last)) return setError("Ngày huấn luyện gần nhất không thể ở tương lai. Nhập ngày đã học, không phải ngày hết hạn.");
    setError("");
    if (!confirming) {
      // Sửa người vốn đã trùng thì không hỏi lại, chỉ hỏi khi giá trị vừa đổi
      const taken = (pick: (p: Person) => string, value: string) =>
        (!person || fold(pick(person)) !== fold(value)) && people.some((p) => p.id !== person?.id && fold(pick(p)) === fold(value));
      const same = [
        taken((p) => p.pid, pid) && `danh số ${pid.trim()}`,
        taken((p) => p.name, name) && `họ tên ${name.trim()}`,
      ].filter(Boolean);
      if (same.length) return setConfirming(`Khoá này đã có ${same.join(" và ")}.`);
    }
    setBusy(true);
    try {
      const values = {
        name: name.trim(), pid: pid.trim(), title: title.trim(), unit, lastDate: last, note: note.trim(), ...(course.subTypes && { subType }),
      };
      if (!person) {
        const sort = Math.max(-1, ...others.map((p) => p.sort ?? -1)) + 1;
        const saved = unwrap(await supabase.from(PEOPLE_TABLE)
          .insert({ id: crypto.randomUUID(), loai_huan_luyen: course.key, createdAt: new Date().toISOString(), sort, ...values }).select());
        onSaved([toPerson(saved[0])], true, more);
        if (more) {
          setName("");
          setPid("");
          setConfirming("");
          setBusy(false);
        }
        return;
      }
      const saved = unwrap(await supabase.from(PEOPLE_TABLE).update(values).eq("id", person.id).select());
      if (!saved.length) throw new Error(ROW_GONE);

      // Đánh lại thứ tự trong đơn vị, chỉ ghi những dòng thay đổi
      const list = [...others];
      list.splice(others.findIndex((p) => p.id === after) + 1, 0, toPerson(saved[0]));
      const moved = list.map((p, sort) => ({ ...p, sort })).filter((p) => list.find((x) => x.id === p.id)!.sort !== p.sort);
      const orderChanged = list.map((p) => p.id).join() !== people.filter((p) => list.some((x) => x.id === p.id)).map((p) => p.id).join();
      if (orderChanged) {
        const results = await Promise.all(moved.map((p) => supabase.from(PEOPLE_TABLE).update({ sort: p.sort }).eq("id", p.id)));
        results.forEach(unwrap);
      }
      const self = (orderChanged && moved.find((p) => p.id === person.id)) || toPerson(saved[0]);
      onSaved([self, ...(orderChanged ? moved.filter((p) => p.id !== person.id) : [])], false, false);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${person ? "Sửa" : "Thêm người vào"} ${course.title}`} width={620} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{person ? "Huỷ" : "Đóng"}</button>
          {!person && <button className="btn btn-ghost" disabled={busy} onClick={() => { again.current = true; }}>Lưu và thêm tiếp</button>}
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : confirming ? "Vẫn lưu" : "Lưu"}</button>
        </>
      }
    >
      <div className={styles.grid}>
        <Field label="Họ và tên *" value={name} onChange={change(setName)} autoFocus />
        <Field label="Danh số *" value={pid} onChange={change(setPid)} />
        <Field label="Chức danh *" value={title} onChange={setTitle} />
        <Select label="Đơn vị *" value={unit} onChange={(v) => { setUnit(v); setAfter(""); }} placeholder="-- Chọn đơn vị --" options={Object.fromEntries(units.map((u) => [u, u]))} />
        {course.subTypes && (
          <Select label="Loại *" value={subType} onChange={setSubType} placeholder="-- Chọn --" options={{ "T-BOSIET": "T-BOSIET (lần đầu)", "T-FOET": "T-FOET (huấn luyện lại)" }} />
        )}
        <DateField label="Ngày huấn luyện gần nhất *" defaultValue={last} onChange={setLast} />
        {person && (
          <Select label="Thứ tự trong đơn vị" value={after} onChange={setAfter} placeholder="Đứng đầu" options={Object.fromEntries(others.map((p) => [p.id, `Sau ${p.name}`]))} />
        )}
      </div>
      <Field label="Ghi chú" value={note} onChange={setNote} />
      {confirming && <p className={styles.warning} role="alert">{confirming} Kiểm tra lại, đúng thì bấm “Vẫn lưu”.</p>}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
