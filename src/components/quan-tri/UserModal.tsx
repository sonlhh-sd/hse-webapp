"use client";

import { useState } from "react";
import { MENU } from "@/lib/menu";
import type { Profile } from "@/lib/profile";
import { errorMessage } from "@/lib/supabase";
import { unitNames, unitsOfPage } from "@/lib/units";
import { ErrorBox, Field, Modal, Select, Tick } from "../Modal";
import { callAdmin, GRANTABLE, isPending, saveProfile, SCOPES, SUGGESTED, type Scope, type Unit } from "./admin";
import styles from "./AdminPage.module.css";

interface UserModalProps {
  user?: Profile;
  me: Profile;
  users: Profile[];
  units: Unit[];
  onClose: () => void;
  onCreated: (username: string) => void;
  onSaved: (user: Profile) => void;
}

const SECTIONS = { "theo-doi": "Theo dõi & Báo cáo", "ung-dung": "Ứng dụng nghiệp vụ" };

export function UserModal({ user, me, users, units, onClose, onCreated, onSaved }: UserModalProps) {
  const pending = !!user && isPending(user);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [fullname, setFullname] = useState(user?.fullname ?? "");
  const [danhSo, setDanhSo] = useState(user?.danhSo ?? "");
  const [admin, setAdmin] = useState(user?.role === "admin");
  const [perms, setPerms] = useState(pending && !user.perms.length ? SUGGESTED : user?.role === "viewer" ? [] : user?.perms ?? []);
  const [scoped, setScoped] = useState<Record<Scope["field"], string[]>>({ ktUnits: user?.ktUnits ?? [], capPhatUnits: user?.capPhatUnits ?? [] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const names = unitNames(units);
  const same = (a: string, b: string) => names.key(a) === names.key(b);
  const togglePage = (slug: string, on: boolean) => {
    setPerms(on ? [...perms, slug] : perms.filter((p) => p !== slug));
    const scope = SCOPES.find((s) => s.slug === slug);
    if (scope && !on) setScoped({ ...scoped, [scope.field]: [] });
  };

  const save = async () => {
    const name = username.trim().toLowerCase().replace(/@vietsov\.com\.vn$/, "");
    if (!user) {
      if (!/^[a-z0-9._-]+$/.test(name)) return setError("Tài khoản là phần trước @vietsov.com.vn, ví dụ sonlhh.sd.");
      if (users.some((u) => u.username.toLowerCase() === name)) return setError("Tài khoản này đã có.");
      if (password.length < 6) return setError("Mật khẩu tối thiểu 6 ký tự.");
      if (password !== again) return setError("Mật khẩu nhập lại không khớp.");
    }
    if (!fullname.trim()) return setError("Nhập họ và tên.");
    setError("");
    setBusy(true);
    const values = {
      fullname: fullname.trim(), danhSo: danhSo.trim(), role: admin ? ("admin" as const) : ("user" as const),
      perms: admin ? MENU.map((m) => m.slug) : perms,
      ktUnits: admin ? unitsOfPage(units, "kiem-tra-cac-cap") : perms.includes("kiem-tra-cac-cap") ? scoped.ktUnits : [],
      capPhatUnits: admin ? unitsOfPage(units, "cap-phat-bhld") : perms.includes("cap-phat-bhld") ? scoped.capPhatUnits : [],
      ...(pending && { active: true, pendingApproval: false }),
    };
    try {
      if (user) {
        await saveProfile(user.id, values);
        onSaved({ ...user, ...values });
        return;
      }
      let id: string | undefined;
      try {
        ({ id } = await callAdmin({ action: "create", username: name, password, ...values, active: true }));
      } catch (e) {
        throw new Error(`${errorMessage(e)}. Cách khác: mời người này tự đăng ký ở nút Đăng nhập, rồi bạn duyệt trong danh sách`);
      }
      // Hàm máy chủ không nhận ktUnits nên ghi thêm sau khi tạo
      if (id && values.ktUnits.length) {
        await saveProfile(id, { ktUnits: values.ktUnits }).catch(() => {
          throw new Error("tài khoản đã được tạo nhưng chưa giao được đơn vị kiểm tra. Đóng cửa sổ này, tải lại trang rồi mở tài khoản để giao");
        });
      }
      onCreated(name);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}.`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={!user ? "Thêm người dùng" : pending ? `Duyệt tài khoản ${user.username}` : `Sửa tài khoản ${user.username}`} width={680} keepOpen
      onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : !user ? "Tạo tài khoản" : pending ? "Duyệt" : "Lưu"}</button>
        </>
      }
    >
      <div className={styles.grid}>
        {!user && (
          <>
            <Field label="Tài khoản *" value={username} onChange={setUsername} placeholder="VD: sonlhh.sd" autoComplete="off" autoFocus />
            <span />
            <Field label="Mật khẩu *" type="password" value={password} onChange={setPassword} autoComplete="new-password" />
            <Field label="Nhập lại mật khẩu *" type="password" value={again} onChange={setAgain} autoComplete="new-password" />
          </>
        )}
        <Field label="Họ và tên *" value={fullname} onChange={setFullname} />
        <Field label="Danh số" value={danhSo} onChange={setDanhSo} />
        <Select
          label={user?.id === me.id ? "Vai trò (không tự đổi của mình)" : "Vai trò"} value={admin ? "admin" : "user"} disabled={user?.id === me.id}
          onChange={(v) => setAdmin(v === "admin")} options={{ user: "User, sửa các trang được cấp", admin: "Admin, toàn quyền" }}
        />
      </div>
      {!admin && (
        <>
          <p className="muted" style={{ margin: "2px 0 8px" }}>Đánh dấu trang người này được sửa. Không đánh dấu trang nào thì chỉ xem.</p>
          <div className={styles.pages}>
            {(Object.keys(SECTIONS) as Array<keyof typeof SECTIONS>).map((group) => (
              <fieldset key={group}>
                <legend>{SECTIONS[group]}</legend>
                {GRANTABLE.filter((m) => m.group === group).map((m) => {
                  const scope = SCOPES.find((s) => s.slug === m.slug);
                  const on = perms.includes(m.slug);
                  return (
                    <div key={m.slug}>
                      <Tick label={m.title} checked={on} onChange={(v) => togglePage(m.slug, v)} />
                      {on && scope && (
                        <UnitTicks
                          scope={scope} chosen={scoped[scope.field]} units={unitsOfPage(units, m.slug)} same={same}
                          onChange={(list) => setScoped({ ...scoped, [scope.field]: list })}
                        />
                      )}
                    </div>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </>
      )}
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}

interface UnitTicksProps {
  scope: Scope;
  chosen: string[];
  units: string[];
  same: (a: string, b: string) => boolean;
  onChange: (list: string[]) => void;
}

function UnitTicks({ scope, chosen, units, same, onChange }: UnitTicksProps) {
  const extra = chosen.filter((c) => !units.some((u) => same(u, c)));
  return (
    <div className={styles.units}>
      <span className={chosen.length ? undefined : styles.bad}>{scope.hint}{chosen.length ? ":" : ": chưa chọn đơn vị nào"}</span>
      {[...units, ...extra].map((u) => {
        const on = chosen.some((c) => same(c, u));
        return (
          <Tick
            key={u} label={extra.includes(u) ? `${u} (không còn trong danh mục)` : u} checked={on}
            // Xếp lại theo thứ tự danh mục và dùng tên hiện tại
            onChange={(v) => onChange([...units, ...extra].filter((x) => (same(x, u) ? v : chosen.some((c) => same(c, x)))))}
          />
        );
      })}
    </div>
  );
}
