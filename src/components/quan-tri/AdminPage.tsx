"use client";

import { Settings } from "lucide-react";
import { useState } from "react";
import type { InspectionRow } from "@/lib/kt-nop";
import { toArray, toProfile, type Profile } from "@/lib/profile";
import { supabase, unwrap } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import { LoadState } from "../LoadState";
import { LoginRequired } from "../LoginRequired";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import type { Unit } from "./admin";
import styles from "./AdminPage.module.css";
import { AssignTab } from "./AssignTab";
import { UnitsTab } from "./UnitsTab";
import { UsersTab } from "./UsersTab";

export interface AdminData {
  users: Profile[];
  units: Unit[];
  /** Số liệu kiểm tra cấp 1, 2 đã nộp */
  inspections: InspectionRow[];
}

async function loadData(): Promise<AdminData> {
  const [users, units, inspections] = await Promise.all([
    supabase.from("profiles").select("*"),
    supabase.from("DonVi").select("*"),
    supabase.from("KiemTraCacCap_12").select("type,thang,donVi"),
  ]);
  return {
    users: unwrap(users).map(toProfile).sort((a, b) => a.username.localeCompare(b.username)),
    units: unwrap(units).map((u) => ({ ...u, ten_cu: toArray(u.ten_cu), pages: toArray(u.pages) }) as Unit),
    inspections: unwrap(inspections) as InspectionRow[],
  };
}

export function AdminPage() {
  const { user, loading } = useAuth();
  return (
    <Shell>
      <PageTitle icon={Settings} title="Quản trị hệ thống">Tài khoản, quyền sửa từng trang, đơn vị được giao và danh mục đơn vị.</PageTitle>
      {!loading && !user && <LoginRequired>Trang này chỉ dành cho Admin.</LoginRequired>}
      {user && user.role !== "admin" && <p className="card" style={{ padding: "20px 24px" }}>Trang này chỉ dành cho Admin. Cần quyền gì, bạn liên hệ Admin để được cấp.</p>}
      {user?.role === "admin" && <Admin user={user} />}
    </Shell>
  );
}

const TABS = { users: "Người dùng", assign: "Phân công đơn vị", units: "Danh mục đơn vị" };

function Admin({ user }: { user: Profile }) {
  const { data, setData, error, reload } = useLoad(loadData);
  const [tab, setTab] = useState<keyof typeof TABS>("users");
  if (!data) return <LoadState error={error} retry={() => void reload()} />;

  const update = (patch: (old: AdminData) => Partial<AdminData>) => setData((old) => old && { ...old, ...patch(old) });
  return (
    <>
      <div className={styles.tabs} role="tablist">
        {(Object.keys(TABS) as Array<keyof typeof TABS>).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{TABS[t]}</button>
        ))}
      </div>
      {tab === "users" && <UsersTab data={data} me={user} update={update} reload={reload} />}
      {tab === "assign" && <AssignTab data={data} me={user} update={update} />}
      {tab === "units" && <UnitsTab data={data} update={update} reload={reload} />}
    </>
  );
}
