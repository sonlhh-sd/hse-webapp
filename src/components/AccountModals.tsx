"use client";

import { useState } from "react";
import type { Profile } from "@/lib/profile";
import { emailOf, errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import { ErrorBox, Field, Modal, OkBox } from "./Modal";

function useTask() {
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<string>) => {
    setError("");
    setOk("");
    setBusy(true);
    try {
      setOk(await task());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { error, ok, busy, run };
}

function checkNewPassword(password: string, confirm: string) {
  if (password.length < 6) throw new Error("Mật khẩu mới phải có tối thiểu 6 ký tự.");
  if (password !== confirm) throw new Error("Mật khẩu xác nhận không khớp.");
}

/** Mở khi người dùng bấm liên kết đặt lại mật khẩu trong email. */
export function RecoveryModal({ onClose }: { onClose: () => void }) {
  const { error, ok, busy, run } = useTask();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const save = () =>
    run(async () => {
      checkNewPassword(password, confirm);
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      return "Đã đặt mật khẩu mới.";
    });

  return (
    <Modal
      title="Đặt mật khẩu mới" width={420} onClose={onClose} onSubmit={save}
      footer={
        ok
          ? <button type="button" className="btn" onClick={onClose}>Đóng</button>
          : <button className="btn btn-accent" disabled={busy}>Cập nhật mật khẩu</button>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <OkBox>{ok}</OkBox>
      <Field label="Mật khẩu mới" type="password" value={password} onChange={setPassword} placeholder="Tối thiểu 6 ký tự" autoComplete="new-password" autoFocus />
      <Field label="Xác nhận mật khẩu mới" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
    </Modal>
  );
}

export function ChangePasswordModal({ user, onClose }: { user: Profile; onClose: () => void }) {
  const { error, ok, busy, run } = useTask();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const save = () =>
    run(async () => {
      if (!current) throw new Error("Vui lòng nhập mật khẩu hiện tại.");
      checkNewPassword(password, confirm);
      if (password === current) throw new Error("Mật khẩu mới phải khác mật khẩu hiện tại.");
      const check = await supabase.auth.signInWithPassword({ email: emailOf(user.username), password: current });
      if (check.error) throw new Error("Mật khẩu hiện tại không đúng.");
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setCurrent("");
      setPassword("");
      setConfirm("");
      return "Đổi mật khẩu thành công.";
    });

  return (
    <Modal
      title="Đổi mật khẩu" width={420} onClose={onClose} onSubmit={save}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
          <button className="btn btn-accent" disabled={busy}>Cập nhật</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <OkBox>{ok}</OkBox>
      <Field label="Mật khẩu hiện tại" type="password" value={current} onChange={setCurrent} autoComplete="current-password" autoFocus />
      <Field label="Mật khẩu mới" type="password" value={password} onChange={setPassword} placeholder="Tối thiểu 6 ký tự" autoComplete="new-password" />
      <Field label="Xác nhận mật khẩu mới" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
    </Modal>
  );
}

export function ProfileModal({ user, onClose }: { user: Profile; onClose: () => void }) {
  const { reload } = useAuth();
  const { error, ok, busy, run } = useTask();
  const [fullname, setFullname] = useState(user.fullname);
  const [danhSo, setDanhSo] = useState(user.danhSo);

  const save = () =>
    run(async () => {
      if (!fullname.trim()) throw new Error("Vui lòng nhập họ và tên.");
      const { error: err } = await supabase
        .from("profiles")
        .update({ fullname: fullname.trim(), danhSo: danhSo.trim(), updated: new Date().toISOString() })
        .eq("id", user.id)
        .select("id")
        .single();
      if (err) throw err;
      await reload();
      return "Đã cập nhật thông tin.";
    });

  return (
    <Modal
      title="Hồ sơ cá nhân" onClose={onClose} onSubmit={save}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Đóng</button>
          <button className="btn btn-accent" disabled={busy}>Lưu thông tin</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <OkBox>{ok}</OkBox>
      <Field label="Tên đăng nhập" value={user.username} disabled />
      <Field label="Họ và tên *" value={fullname} onChange={setFullname} autoFocus />
      <Field label="Danh số" value={danhSo} onChange={setDanhSo} />
    </Modal>
  );
}
