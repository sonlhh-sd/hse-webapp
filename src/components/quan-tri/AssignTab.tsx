"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { missingSubmissions } from "@/lib/kt-nop";
import { MENU } from "@/lib/menu";
import type { Profile } from "@/lib/profile";
import { errorMessage } from "@/lib/supabase";
import { unitNames, unitsOfPage } from "@/lib/units";
import table from "../dataTable.module.css";
import { ErrorBox, OkBox } from "../Modal";
import { saveProfile, SCOPES } from "./admin";
import type { AdminData } from "./AdminPage";
import styles from "./AdminPage.module.css";

interface AssignTabProps {
  data: AdminData;
  me: Profile;
  update: (patch: (old: AdminData) => Partial<AdminData>) => void;
}

/** Nhìn theo đơn vị: ai phụ trách đơn vị nào. Đổi là lưu ngay. */
export function AssignTab({ data, me, update }: AssignTabProps) {
  const [scope, setScope] = useState(SCOPES[0]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const names = unitNames(data.units);
  const people = data.users.filter((u) => u.role === "user" && u.active);
  const units = unitsOfPage(data.units, scope.slug);
  const missing = scope.slug === "kiem-tra-cac-cap" ? missingSubmissions(data.units, data.inspections, me, new Date()) : null;
  const inCharge = (u: Profile, unit: string) => u.perms.includes(scope.slug) && u[scope.field].some((x) => names.key(x) === names.key(unit));

  const change = async (person: Profile, unit: string, add: boolean) => {
    setNotice("");
    setError("");
    setBusy(true);
    const others = person[scope.field].filter((x) => names.key(x) !== names.key(unit));
    const patch = {
      [scope.field]: add ? [...others, unit] : others,
      ...(add && !person.perms.includes(scope.slug) && { perms: [...person.perms, scope.slug] }),
    };
    try {
      await saveProfile(person.id, patch);
      update((old) => ({ users: old.users.map((u) => (u.id === person.id ? { ...u, ...patch } : u)) }));
      setNotice(add ? `Đã giao ${unit} cho ${person.username}.` : `Đã bỏ ${person.username} khỏi ${unit}.`);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox><ErrorBox>{error}</ErrorBox></div>
      <div className="toolbar">
        <select
          className="inp" aria-label="Trang" value={scope.slug}
          onChange={(e) => { setScope(SCOPES.find((s) => s.slug === e.target.value)!); setNotice(""); setError(""); }}
        >
          {SCOPES.map((s) => <option key={s.slug} value={s.slug}>{MENU.find((m) => m.slug === s.slug)?.title}</option>)}
        </select>
        <span className="muted">{scope.hint}. Một người phụ trách được nhiều đơn vị. Thay đổi được lưu ngay.</span>
      </div>
      {!units.length && <div className={table.empty}>Chưa có đơn vị nào được bật cho trang này. Bật ở mục Danh mục đơn vị.</div>}
      <div className={styles.cards}>
        {units.map((unit) => {
          const mine = people.filter((u) => inCharge(u, unit));
          const late = missing?.find((m) => m.unit === unit);
          return (
            <section key={unit} className="card">
              <h3>{unit}</h3>
              {missing && <p className={late ? styles.bad : styles.good}>{late ? `Chưa nộp: ${late.months.join(", ")}` : "Đã nộp đủ các tháng trước"}</p>}
              {mine.length ? (
                <ul>
                  {mine.map((u) => (
                    <li key={u.id}>
                      {u.fullname || u.username}
                      <button aria-label={`Bỏ ${u.username} khỏi ${unit}`} disabled={busy} onClick={() => void change(u, unit, false)}><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.bad}>Chưa có ai phụ trách nên không User nào nhập được số liệu của đơn vị này.</p>
              )}
              <select
                className="inp" aria-label={`Thêm người phụ trách ${unit}`} value="" disabled={busy}
                onChange={(e) => { const u = people.find((x) => x.id === e.target.value); if (u) void change(u, unit, true); }}
              >
                <option value="">Thêm người phụ trách...</option>
                {people.filter((u) => !mine.includes(u)).map((u) => (
                  <option key={u.id} value={u.id}>{u.fullname || u.username} ({u.username}){u.perms.includes(scope.slug) ? "" : ", sẽ được cấp quyền trang"}</option>
                ))}
              </select>
            </section>
          );
        })}
      </div>
    </>
  );
}
