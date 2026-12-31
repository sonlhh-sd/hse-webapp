"use client";

import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import type { Profile } from "@/lib/profile";
import { errorMessage } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { ErrorBox, Modal, OkBox } from "../Modal";
import { callAdmin, grantedPages, isPending, saveProfile, SCOPES } from "./admin";
import type { AdminData } from "./AdminPage";
import styles from "./AdminPage.module.css";
import { UserModal } from "./UserModal";

interface UsersTabProps {
  data: AdminData;
  me: Profile;
  update: (patch: (old: AdminData) => Partial<AdminData>) => void;
  reload: () => Promise<void>;
}

type Dialog = { kind: "add" } | { kind: "edit" | "lock" | "delete"; user: Profile } | null;

export function UsersTab({ data, me, update, reload }: UsersTabProps) {
  const auth = useAuth();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setDialog(null), []);

  const pending = data.users.filter(isPending);
  const q = query.trim().toLowerCase();
  const shown = data.users
    .filter((u) => (!role || (role === "admin") === (u.role === "admin")) && (!q || `${u.username} ${u.fullname} ${u.danhSo}`.toLowerCase().includes(q)))
    .sort((a, b) => Number(isPending(b)) - Number(isPending(a)));

  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const finish = (text: string) => {
    setNotice(text);
    close();
  };
  const replace = (user: Profile) => update((old) => ({ users: old.users.map((u) => (u.id === user.id ? user : u)) }));

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox></div>
      {pending.length > 0 && (
        <p className={styles.warning}>
          <b>{pending.length} tài khoản</b> tự đăng ký đang chờ duyệt: {pending.map((u) => u.username).join(", ")}. Bấm “Duyệt” ở đầu danh sách.
        </p>
      )}
      <div className="toolbar">
        <input className={`inp ${table.search}`} type="search" aria-label="Tìm người dùng" placeholder="Tìm tài khoản, họ tên, danh số..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="inp" aria-label="Vai trò" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Mọi vai trò</option>
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
        <span className="muted">{shown.length} tài khoản</span>
        <div className="spacer" />
        <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm người dùng</button>
      </div>

      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead><tr><th>Tài khoản</th><th>Danh số</th><th>Quyền sửa</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {!shown.length && <tr><td colSpan={5} className={table.empty}>Không có người dùng phù hợp.</td></tr>}
            {shown.map((u) => (
              <tr key={u.id}>
                <td className={table.name}>{u.fullname || u.username}<span className={table.sub}>{u.username}</span></td>
                <td data-label="Danh số">{u.danhSo || "—"}</td>
                <td data-label="Quyền sửa" className={table.wrap}><Rights user={u} /></td>
                <td data-label="Trạng thái">
                  <span className={`badge ${isPending(u) ? "badge-orange" : u.active ? "badge-green" : "badge-gray"}`}>
                    {isPending(u) ? "Chờ duyệt" : u.active ? "Hoạt động" : "Đã khoá"}
                  </span>
                </td>
                <td className={table.actions}>
                  <button className={`btn btn-sm ${isPending(u) ? "" : "btn-ghost"}`} onClick={() => open({ kind: "edit", user: u })}>{isPending(u) ? "Duyệt" : "Sửa"}</button>
                  {u.id !== me.id && (
                    <>
                      {!isPending(u) && <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "lock", user: u })}>{u.active ? "Khoá" : "Mở khoá"}</button>}
                      <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", user: u })}>Xoá</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <UserModal
          user={dialog.kind === "edit" ? dialog.user : undefined} me={me} users={data.users} units={data.units} onClose={close}
          onCreated={(name) => { finish(`Đã tạo tài khoản ${name}.`); void reload(); }}
          onSaved={(u) => {
            replace(u);
            if (u.id === me.id) void auth.reload();
            finish(`Đã lưu tài khoản ${u.username}.`);
          }}
        />
      )}
      {dialog?.kind === "lock" && (
        <ConfirmModal
          title={dialog.user.active ? "Khoá tài khoản" : "Mở khoá tài khoản"} button={dialog.user.active ? "Khoá" : "Mở khoá"} onClose={close}
          action={async () => {
            const active = !dialog.user.active;
            await saveProfile(dialog.user.id, { active });
            replace({ ...dialog.user, active });
            finish(`Đã ${active ? "mở khoá" : "khoá"} tài khoản ${dialog.user.username}.`);
          }}
        >
          {dialog.user.active
            ? <>Khoá <b>{dialog.user.username}</b>? Người này sẽ không xem được dữ liệu nội bộ và không sửa được gì cho tới khi mở lại.</>
            : <>Mở khoá <b>{dialog.user.username}</b> với các quyền đã cấp trước đó?</>}
        </ConfirmModal>
      )}
      {dialog?.kind === "delete" && (
        <ConfirmModal
          title="Xoá tài khoản" button="Xoá" danger onClose={close}
          action={async () => {
            await callAdmin({ action: "delete", username: dialog.user.username });
            update((old) => ({ users: old.users.filter((u) => u.id !== dialog.user.id) }));
            finish(`Đã xoá tài khoản ${dialog.user.username}.`);
          }}
        >
          Xoá hẳn <b>{dialog.user.username}</b> ({dialog.user.fullname || "chưa có tên"})? Số liệu người này đã nhập vẫn còn. Thao tác không hoàn tác được; chỉ muốn tạm dừng thì dùng “Khoá”.
        </ConfirmModal>
      )}
    </>
  );
}

function Rights({ user }: { user: Profile }) {
  if (isPending(user)) return "Chưa phân quyền";
  if (user.role === "admin") return <b>Toàn quyền</b>;
  const pages = grantedPages(user);
  if (user.role === "viewer" || !pages.length) return "Chỉ xem";
  return (
    <>
      <b title={pages.map((m) => m.title).join(", ")}>{pages.length} trang</b>
      {SCOPES.filter((s) => user.perms.includes(s.slug)).map((s) => (
        <span key={s.slug} className={table.sub}>
          {s.short}: {user[s.field].length ? user[s.field].join(", ") : <b className={styles.bad}>chưa giao đơn vị</b>}
        </span>
      ))}
    </>
  );
}

interface ConfirmModalProps {
  title: string;
  button: string;
  danger?: boolean;
  action: () => Promise<void>;
  onClose: () => void;
  children: React.ReactNode;
}

export function ConfirmModal({ title, button, danger, action, onClose, children }: ConfirmModalProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(`Chưa làm được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title} onClose={onClose} onSubmit={() => void run()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className={`btn ${danger ? "btn-danger" : "btn-accent"}`} disabled={busy}>{busy ? "Đang xử lý..." : button}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <div>{children}</div>
    </Modal>
  );
}
