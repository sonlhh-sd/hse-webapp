"use client";

import { useState } from "react";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { unitNames } from "@/lib/units";
import { ErrorBox, Field, Modal, Select, Tick } from "../Modal";
import { GROUPS, newCode, UNIT_PAGES, type Unit } from "./admin";
import styles from "./AdminPage.module.css";

/** Biểu tượng thẻ đơn vị ở trang Cấp phát BHLĐ */
const ICONS = {
  "": "Toà nhà (mặc định)", anchor: "Mỏ neo", package: "Thùng hàng", wrench: "Cờ lê", truck: "Xe tải", car: "Ô tô con",
  landmark: "Trụ sở", flask: "Ống nghiệm", "hard-hat": "Mũ bảo hộ", users: "Nhóm người",
};

interface UnitModalProps {
  unit?: Unit;
  units: Unit[];
  onClose: () => void;
  onSaved: (unit: Unit, renamed: boolean, isNew: boolean) => void;
}

export function UnitModal({ unit, units, onClose, onSaved }: UnitModalProps) {
  const [name, setName] = useState(unit?.ten ?? "");
  const [group, setGroup] = useState(unit?.nhom ?? "phong_ban");
  const [icon, setIcon] = useState(unit?.icon ?? "");
  const [pages, setPages] = useState(unit?.pages ?? []);
  const [note, setNote] = useState(unit?.ghi_chu ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const ten = name.trim().replace(/\s+/g, " ");
    if (!ten) return setError("Nhập tên đơn vị.");
    const names = unitNames(units);
    const clash = units.find((u) => u.ma !== unit?.ma && names.key(u.ma) === names.key(ten));
    if (clash) return setError(`Tên này trùng với đơn vị “${clash.ten}” (tên hiện tại hoặc tên cũ).`);
    setError("");
    setBusy(true);
    try {
      const renamed = !!unit && unit.ten !== ten;
      const next: Unit = {
        ma: unit?.ma ?? newCode(ten, units), ten, nhom: group, icon, pages, ghi_chu: note.trim(),
        // Nhớ tên cũ để số liệu đã nhập vẫn nhận ra đúng đơn vị
        ten_cu: renamed ? [...new Set([...unit.ten_cu, unit.ten])].filter((x) => x !== ten) : unit?.ten_cu ?? [],
        sort: unit?.sort ?? Math.max(0, ...units.map((u) => u.sort ?? 0)) + 10,
        active: unit?.active ?? true, he_thong: unit?.he_thong ?? false, muc_gop: group === "muc_gop",
      };
      const { ma, ...values } = next;
      const row = { ...values, updated_at: new Date().toISOString() };
      const saved = unwrap(await (unit
        ? supabase.from("DonVi").update(row).eq("ma", ma).select("ma")
        : supabase.from("DonVi").insert({ ma, ...row }).select("ma")));
      if (!saved.length) throw new Error(ROW_GONE);
      onSaved(next, renamed, !unit);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  const groups = Object.fromEntries(Object.entries(GROUPS).filter(([k]) => k !== "he_thong" || unit?.he_thong));
  return (
    <Modal
      title={unit ? "Sửa đơn vị" : "Thêm đơn vị"} width={560} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <Field label={unit?.he_thong ? "Tên đơn vị (đơn vị hệ thống, không đổi tên được)" : "Tên đơn vị *"} value={name} onChange={setName} disabled={unit?.he_thong} autoFocus />
      <div className={styles.grid}>
        <Select label="Nhóm" value={group} onChange={setGroup} options={groups} disabled={unit?.he_thong} />
        <Select label="Biểu tượng ở trang Cấp phát BHLĐ" value={icon} onChange={setIcon} options={ICONS} />
      </div>
      <div className={styles.pages}>
        <fieldset>
          <legend>Trang được chọn đơn vị này</legend>
          {Object.entries(UNIT_PAGES).map(([page, title]) => (
            <Tick key={page} label={title} checked={pages.includes(page)} onChange={(on) => setPages(on ? [...pages, page] : pages.filter((p) => p !== page))} />
          ))}
        </fieldset>
      </div>
      <Field label="Ghi chú" value={note} onChange={setNote} />
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
