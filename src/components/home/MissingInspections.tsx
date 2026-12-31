"use client";

import { useEffect, useState } from "react";
import { missingSubmissions, type InspectionRow, type MissingUnit, type UnitRow } from "@/lib/kt-nop";
import type { Profile } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import styles from "./HomePage.module.css";

export function MissingInspections({ user }: { user: Profile }) {
  const [missing, setMissing] = useState<MissingUnit[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [units, rows] = await Promise.all([
        supabase.from("DonVi").select("ma,ten,ten_cu,sort,active,pages"),
        supabase.from("KiemTraCacCap_12").select("type,thang,donVi"),
      ]);
      if (units.error) throw units.error;
      if (rows.error) throw rows.error;
      if (!active) return;
      setMissing(missingSubmissions(units.data as UnitRow[], rows.data as InspectionRow[], user, new Date()));
    })().catch((e) => console.warn("[Tổng quan] Theo dõi nộp số liệu cấp 1/2:", errorMessage(e)));
    return () => {
      active = false;
    };
  }, [user]);

  if (!missing.length) return null;
  return (
    <div className={styles.alert}>
      <b>
        Kiểm tra cấp 1, cấp 2:{" "}
        {user.role === "admin" ? `${missing.length} đơn vị chưa nộp số liệu` : "đơn vị của bạn chưa nộp số liệu"}
      </b>
      {missing.map((m) => (
        <div key={m.unit}><b>{m.unit}</b>: {m.months.join(", ")}</div>
      ))}
      <a href="/kiem-tra-cac-cap.html">Mở trang Kiểm tra các cấp →</a>
    </div>
  );
}
