"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { errorMessage, supabase } from "@/lib/supabase";
import { isWebLink } from "@/lib/web-link";
import { ErrorBox, Field, Modal } from "../Modal";
import type { Task } from "./SvodkaPage";
import styles from "./SvodkaPage.module.css";

interface SvodkaModalProps {
  task?: Task;
  /** Thứ tự cho tác vụ mới */
  order: number;
  onClose: () => void;
  onSaved: (name: string) => void;
}

interface StepDraft {
  id: string;
  content: string;
}

const newStep = (): StepDraft => ({ id: crypto.randomUUID(), content: "" });

export function SvodkaModal({ task, order, onClose, onSaved }: SvodkaModalProps) {
  const [id] = useState(() => task?.id ?? crypto.randomUUID());
  const [name, setName] = useState(task?.name ?? "");
  const [link, setLink] = useState(task?.link ?? "");
  const [account, setAccount] = useState(task?.account ?? "");
  const [password, setPassword] = useState(task?.password ?? "");
  const [steps, setSteps] = useState<StepDraft[]>(() => (task?.steps.length ? task.steps.map(({ id: key, content }) => ({ id: key, content })) : [newStep()]));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const move = (from: number, to: number) => {
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    setSteps(next);
  };

  const save = async () => {
    if (!name.trim()) return setError("Vui lòng nhập tên tác vụ.");
    if (link.trim() && !isWebLink(link.trim())) return setError("Link phải bắt đầu bằng http:// hoặc https://.");
    setError("");
    setBusy(true);
    try {
      const updated_at = new Date().toISOString();
      const kept = steps.filter((s) => s.content.trim());
      const must = async (request: PromiseLike<{ error: unknown }>) => {
        const { error: err } = await request;
        if (err) throw err;
      };
      await must(supabase.from("Svodka_TacVu").upsert({
        id, name: name.trim(), link: link.trim(), account: account.trim(), sort_order: task?.sort_order ?? order, updated_at,
      }));
      await must(supabase.from("Svodka_MatKhau").upsert({ tacvu_id: id, password, updated_at }));
      // Ghi các bước mới trước rồi mới xoá bước thừa, để lỗi giữa chừng không làm mất hướng dẫn
      if (kept.length) {
        await must(supabase.from("Svodka_Buoc").upsert(
          kept.map((s, i) => ({ id: s.id, tacvu_id: id, content: s.content.trim(), sort_order: i, updated_at })),
        ));
      }
      const removed = (task?.steps ?? []).filter((s) => !kept.some((k) => k.id === s.id)).map((s) => s.id);
      if (removed.length) await must(supabase.from("Svodka_Buoc").delete().in("id", removed));
      onSaved(name.trim());
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={task ? "Sửa tác vụ nhập" : "Thêm tác vụ nhập"} width={640} keepOpen onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <Field label="Tên tác vụ nhập *" value={name} onChange={setName} placeholder="VD: Nhập số giờ công lao động an toàn" autoFocus />
      <Field label="Link trang nhập" value={link} onChange={setLink} placeholder="http://..." />
      <Field label="Tài khoản" value={account} onChange={setAccount} autoComplete="off" />
      <Field label="Mật khẩu" value={password} onChange={setPassword} autoComplete="off" />
      <b>Các bước hướng dẫn</b>
      <ol className={styles.edit}>
        {steps.map((s, i) => (
          <li key={s.id}>
            <input
              className="inp" aria-label={`Bước ${i + 1}`} value={s.content}
              onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, content: e.target.value } : x)))}
            />
            <button type="button" aria-label="Đưa lên" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
            <button type="button" aria-label="Đưa xuống" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
            <button type="button" aria-label="Bỏ bước" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}><X size={14} /></button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-ghost btn-sm" style={{ marginBottom: 14 }} onClick={() => setSteps([...steps, newStep()])}><Plus size={14} /> Thêm bước</button>
      <ErrorBox>{error}</ErrorBox>
    </Modal>
  );
}
