"use client";

import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import type { UnitNames } from "@/lib/units";
import { ErrorBox, Modal, Select, TextArea, Tick } from "../Modal";
import {
  accidentsIn, AWARD_TABLE, currentQuarter, MAX_UNITS, quarterId, quarterIndex, quarterLabel, toAward, type Accident, type Award,
} from "./award";
import styles from "./AwardPage.module.css";

interface AwardModalProps {
  quarter: number;
  years: number[];
  award?: Award;
  accidents: Accident[];
  units: string[];
  names: UnitNames;
  author: string;
  onQuarter: (quarter: number) => void;
  onClose: () => void;
  onSaved: (award: Award, isNew: boolean) => void;
  onDeleted: (award: Award) => void;
}

type Result = Award["trangThai"] | "cho";
const RESULTS: Record<Result, string> = { xet: "Có xét công nhận", tnld: "Không xét do TNLĐ", cho: "Chưa có kết quả" };

export function AwardModal({ quarter, years, award, accidents, units, names, author, onQuarter, onClose, onSaved, onDeleted }: AwardModalProps) {
  const inQuarter = accidentsIn(accidents, quarter);
  const [result, setResult] = useState<Result>(award?.trangThai ?? (inQuarter.length ? "tnld" : "xet"));
  const [chosen, setChosen] = useState<string[]>((award?.donVi ?? []).map(names.label));
  const [linked, setLinked] = useState<string[]>(award?.tnldIds ?? inQuarter.map((a) => a.id));
  const [note, setNote] = useState(award?.ghiChu ?? "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const year = Math.floor(quarter / 4);
  const options = [...units, ...chosen.filter((u) => !units.some((x) => names.key(x) === names.key(u)))];
  const cases = [
    ...inQuarter,
    ...linked.filter((id) => !inQuarter.some((a) => a.id === id)).map((id) => accidents.find((a) => a.id === id) ?? { id, loai: null, thoiGian: null, ten: "Vụ việc không còn trong trang Tai nạn - Sự cố" }),
  ];
  const change = (update: () => void) => {
    setConfirming(false);
    update();
  };
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    if (result === "cho" && !award) return onClose();
    if (result === "tnld" && !linked.length && !note.trim()) return setError("Chọn vụ tai nạn liên quan hoặc ghi lý do không xét.");
    setError("");
    if (!confirming && (result === "cho" || (result === "xet" && !chosen.length))) return setConfirming(true);
    setBusy(true);
    try {
      const id = quarterId(quarter);
      if (result === "cho") {
        const { data, error: err } = await supabase.from(AWARD_TABLE).delete().eq("id", id).select("id");
        if (err) throw err;
        if (!data.length) throw new Error(ROW_GONE);
        return onDeleted(award!);
      }
      const { data, error: err } = await supabase
        .from(AWARD_TABLE)
        .upsert({
          id, nam: year, quy: (quarter % 4) + 1, trangThai: result,
          donVi: result === "xet" ? chosen : [], tnldIds: result === "tnld" ? linked : [],
          ghiChu: note.trim(), updatedBy: author, updatedAt: new Date().toISOString(),
        })
        .select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onSaved(toAward(data[0]), !award);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Kết quả xét tập thể xuất sắc" width={560} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>
            {busy ? "Đang lưu..." : !confirming ? "Lưu" : result === "cho" ? "Đồng ý xoá kết quả" : "Đồng ý, không có đơn vị nào"}
          </button>
        </>
      }
    >
      <div className={styles.grid}>
        <Select
          label="Năm" value={String(year)} options={Object.fromEntries(years.map((y) => [`${y}`, `${y}`]))}
          onChange={(y) => onQuarter(Math.min(currentQuarter(), quarterIndex(Number(y), (quarter % 4) + 1)))}
        />
        <Select
          label="Quý" value={String(quarter)} onChange={(v) => onQuarter(Number(v))}
          options={Object.fromEntries([1, 2, 3, 4].map((k) => quarterIndex(year, k)).filter((i) => i <= currentQuarter()).map((i) => [i, `Quý ${quarterLabel(i)}`]))}
        />
      </div>
      <Select label="Kết quả xét quý" value={result} options={RESULTS} onChange={(v) => change(() => setResult(v as Result))} />

      {inQuarter.length > 0 && result !== "cho" && (
        <p className={styles.note}>Trang Tai nạn - Sự cố ghi nhận {inQuarter.length} vụ tai nạn lao động trong quý này. Kiểm tra lại trước khi lưu.</p>
      )}

      {result === "xet" && (
        <fieldset className={styles.choices}>
          <legend>Đơn vị được công nhận ({chosen.length}/{MAX_UNITS})</legend>
          {options.map((u) => (
            <Tick
              key={u} label={u} checked={chosen.includes(u)} disabled={!chosen.includes(u) && chosen.length >= MAX_UNITS}
              onChange={() => change(() => setChosen(toggle(chosen, u)))}
            />
          ))}
          {!options.length && <p className="muted">Chưa có đơn vị nào được bật cho trang này.</p>}
        </fieldset>
      )}
      {result === "tnld" && (
        <fieldset className={styles.choices}>
          <legend>Vụ tai nạn liên quan</legend>
          {cases.map((a) => (
            <Tick
              key={a.id} checked={linked.includes(a.id)} onChange={() => change(() => setLinked(toggle(linked, a.id)))}
              label={`${a.ten ?? "Tai nạn lao động"}${a.thoiGian ? ` · ${formatDate(a.thoiGian.slice(0, 10))}` : ""}`}
            />
          ))}
          {!cases.length && <p className="muted">Không có vụ nào trong quý này. Ghi nhận ở trang Tai nạn - Sự cố trước, hoặc ghi lý do bên dưới.</p>}
        </fieldset>
      )}
      {result !== "cho" && <TextArea label={result === "tnld" ? "Ghi chú / lý do" : "Ghi chú"} value={note} onChange={setNote} rows={2} />}
      {confirming && (
        <p className={styles.note} role="alert">
          {result === "cho" ? `Kết quả đã nhập của quý ${quarterLabel(quarter)} sẽ bị xoá.` : `Quý ${quarterLabel(quarter)} chưa chọn đơn vị nào. Lưu là không có đơn vị được công nhận?`}
        </p>
      )}
      {award?.updatedAt && <p className="muted">Sửa lần cuối: {formatDateTime(award.updatedAt)}{award.updatedBy && ` · bởi ${award.updatedBy}`}</p>}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
