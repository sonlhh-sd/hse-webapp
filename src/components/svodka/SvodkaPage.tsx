"use client";

import { Check, Copy, Database, Eye, EyeOff, Lock, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";
import { isWebLink } from "@/lib/web-link";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoadState } from "../LoadState";
import { OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import { SvodkaModal } from "./SvodkaModal";
import styles from "./SvodkaPage.module.css";

export interface Step {
  id: string;
  tacvu_id: string;
  content: string;
  sort_order: number;
}

export interface Task {
  id: string;
  name: string;
  link: string | null;
  account: string | null;
  sort_order: number | null;
  steps: Step[];
  /** undefined: người xem không có quyền đọc mật khẩu */
  password?: string;
}

async function loadTasks(withPassword: boolean): Promise<Task[]> {
  const [tasks, steps, passwords] = await Promise.all([
    supabase.from("Svodka_TacVu").select("*").order("sort_order"),
    supabase.from("Svodka_Buoc").select("*").order("sort_order"),
    withPassword ? supabase.from("Svodka_MatKhau").select("tacvu_id,password") : null,
  ]);
  const failed = tasks.error ?? steps.error ?? passwords?.error;
  if (failed) throw failed;
  return (tasks.data as Task[]).map((t) => ({
    ...t,
    steps: (steps.data as Step[]).filter((s) => s.tacvu_id === t.id),
    ...(passwords?.data && { password: passwords.data.find((p) => p.tacvu_id === t.id)?.password ?? "" }),
  }));
}

type Dialog = { kind: "add" } | { kind: "edit" | "delete"; task: Task } | null;

export function SvodkaPage() {
  const { user } = useAuth();
  const canSeePassword = user?.role === "admin" || user?.role === "user";
  const load = useCallback(() => loadTasks(canSeePassword), [canSeePassword]);
  const { data: tasks, error, reload } = useLoad(load);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setDialog(null), []);
  const admin = user?.role === "admin";

  const finish = (text: string) => {
    setNotice(text);
    close();
    void reload();
  };

  return (
    <Shell>
      <PageTitle icon={Database} title="Nhập thông tin an toàn trên Svodka">
        Tài khoản và các bước nhập số liệu an toàn lên cổng Svodka.
      </PageTitle>
      <OkBox>{notice}</OkBox>
      {admin && tasks && (
        <div className="toolbar">
          <div className="spacer" />
          <button className="btn btn-accent" onClick={() => { setNotice(""); setDialog({ kind: "add" }); }}><Plus size={16} /> Thêm tác vụ nhập</button>
        </div>
      )}
      {!tasks || error ? (
        <LoadState error={error} retry={() => void reload()} />
      ) : !tasks.length ? (
        <div className={table.empty}>Chưa có tác vụ nhập nào.</div>
      ) : (
        tasks.map((t) => (
          <article key={t.id} className={`card ${styles.task}`}>
            <div className={styles.head}>
              <h3>{t.name}</h3>
              {admin && (
                <div className={table.actions}>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setNotice(""); setDialog({ kind: "edit", task: t }); }}>Sửa</button>
                  <button className="btn btn-danger btn-sm" onClick={() => { setNotice(""); setDialog({ kind: "delete", task: t }); }}>Xoá</button>
                </div>
              )}
            </div>
            <dl className={styles.info}>
              {t.link && isWebLink(t.link) && (
                <div><dt>Link nhập</dt><dd><a href={t.link} target="_blank" rel="noopener noreferrer">{t.link}</a></dd></div>
              )}
              <div><dt>Tài khoản</dt><dd>{t.account || "Chưa có"}</dd></div>
              <div><dt>Mật khẩu</dt><dd><Password value={t.password} /></dd></div>
            </dl>
            {t.steps.length > 0 && (
              <ol className={styles.steps}>{t.steps.map((s) => <li key={s.id}>{s.content}</li>)}</ol>
            )}
          </article>
        ))
      )}
      {admin && tasks && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <SvodkaModal
          task={dialog.kind === "edit" ? dialog.task : undefined} order={tasks.length} onClose={close}
          onSaved={(name) => finish(`Đã lưu tác vụ “${name}”.`)}
        />
      )}
      {admin && dialog?.kind === "delete" && (
        <DeleteModal title="Xoá tác vụ nhập" table="Svodka_TacVu" id={dialog.task.id} onClose={close} onDeleted={() => finish(`Đã xoá tác vụ “${dialog.task.name}”.`)}>
          Xoá <b>{dialog.task.name}</b> cùng các bước hướng dẫn và mật khẩu kèm theo?
        </DeleteModal>
      )}
    </Shell>
  );
}

function Password({ value }: { value?: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (value === undefined) return <span className="muted"><Lock size={13} /> Đăng nhập bằng tài khoản được cấp quyền để xem</span>;
  if (!value) return "Chưa đặt mật khẩu";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setShown(true); // trình duyệt không cho sao chép: hiện ra để chép tay
    }
  };
  return (
    <span className={styles.password}>
      <code>{shown ? value : "••••••••"}</code>
      <button aria-label={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={15} /> : <Eye size={15} />}</button>
      <button aria-label="Sao chép mật khẩu" onClick={() => void copy()}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>
    </span>
  );
}
