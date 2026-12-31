"use client";

import { ExternalLink, FileText, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { canEdit } from "@/lib/profile";
import { supabase } from "@/lib/supabase";
import { isWebLink } from "@/lib/web-link";
import { useAuth } from "../AuthProvider";
import styles from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { OkBox } from "../Modal";
import { Shell } from "../Shell";
import { SopEditModal } from "./SopModals";
import { SOP_TABLE, type Sop } from "./sop";

type Dialog = { kind: "add" } | { kind: "edit" | "delete"; sop: Sop } | null;

const byCode = (a: Sop, b: Sop) => (a.ma_td ?? "").localeCompare(b.ma_td ?? "", "vi", { numeric: true });

export function SopPage() {
  const { user, loading } = useAuth();
  const [rows, setRows] = useState<Sop[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [unit, setUnit] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    const { data, error } = await supabase.from(SOP_TABLE).select("*");
    if (error) setLoadError(error.message);
    else setRows((data as Sop[]).sort(byCode));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const units = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.don_vi).filter((u): u is string => !!u))].sort((a, b) => a.localeCompare(b, "vi")),
    [rows],
  );

  const q = query.trim().toLowerCase();
  const visible = (rows ?? []).filter(
    (r) =>
      (!unit || r.don_vi === unit) &&
      (!q || (r.ma_td ?? "").toLowerCase().includes(q) || (r.ten_sop ?? "").toLowerCase().includes(q)),
  );

  const editable = canEdit(user, "sop");
  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const close = useCallback(() => setDialog(null), []);

  const done = (action: ActivityEntry["action"], verb: string, sop: Sop) => {
    if (user) {
      void logActivity(user, {
        action, module: "SOP / Quy trình", detail: `đã ${verb} ${sop.ma_td ?? "SOP"} “${sop.ten_sop ?? ""}”`,
        ref_table: "sop", ref_id: sop.id,
      });
    }
    setNotice(`Đã ${verb} ${sop.ma_td ?? "tài liệu"}.`);
    close();
  };

  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <FileText size={22} /> Quy trình vận hành tiêu chuẩn (SOP)
      </div>
      <div className="page-desc">
        {loading ? " " : editable ? "Bạn có quyền thêm, chỉnh sửa và xoá tài liệu SOP." : "Bạn chỉ có quyền xem danh sách tài liệu SOP."}
      </div>

      <OkBox>{notice}</OkBox>

      <div className="toolbar">
        <input
          className={`inp ${styles.search}`} type="search" aria-label="Tìm SOP" autoComplete="off"
          placeholder="Tìm theo mã hoặc tên SOP..." value={query} onChange={(e) => setQuery(e.target.value)}
        />
        <select className={`inp ${styles.filter}`} aria-label="Lọc theo đơn vị" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">— Tất cả đơn vị —</option>
          {units.map((u) => <option key={u}>{u}</option>)}
        </select>
        <div className="spacer" />
        {editable && rows && (
          <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm SOP</button>
        )}
      </div>

      {loadError ? (
        <div className={styles.error} role="alert">
          Không tải được danh sách SOP: {loadError}{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : (
        <div className={`table-wrap ${styles.list}`}>
          <table>
            <thead>
              <tr>
                <th style={{ width: 130 }}>Mã tài liệu</th>
                <th>Tên SOP</th>
                <th style={{ width: 180 }}>Đơn vị thực hiện</th>
                <th style={{ width: 130 }}>Ngày phê duyệt</th>
                <th style={{ width: 120 }}>Tài liệu</th>
                {editable && <th style={{ width: 130 }}>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td className={styles.code}>{r.ma_td || "—"}</td>
                  <td className={styles.name}>{r.ten_sop}</td>
                  <td data-label="Đơn vị">{r.don_vi || "—"}</td>
                  <td data-label="Phê duyệt">{formatDate(r.ngay_pd)}</td>
                  <td className={styles.button}>
                    {r.link && isWebLink(r.link) ? (
                      <a className="btn btn-primary btn-sm" href={r.link} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={14} /> Xem
                      </a>
                    ) : (
                      <span className="muted">Chưa có tài liệu</span>
                    )}
                  </td>
                  {editable && (
                    <td className={styles.actions}>
                      <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", sop: r })}>Sửa</button>
                      <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", sop: r })}>Xoá</button>
                    </td>
                  )}
                </tr>
              ))}
              {!visible.length && (
                <tr>
                  <td colSpan={editable ? 6 : 5} className={styles.empty}>
                    {!rows ? "Đang tải…" : rows.length ? "Không có tài liệu nào khớp với bộ lọc." : "Chưa có tài liệu SOP nào."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editable && user && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <SopEditModal
          author={user.fullname || user.username}
          sop={dialog.kind === "edit" ? dialog.sop : undefined}
          onClose={close}
          onSaved={(saved) => {
            setRows((old) => [...(old ?? []).filter((r) => r.id !== saved.id), saved].sort(byCode));
            if (dialog.kind === "edit") done("update", "cập nhật", saved);
            else done("create", "thêm", saved);
          }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá tài liệu SOP" table={SOP_TABLE} id={dialog.sop.id} onClose={close}
          onDeleted={() => {
            setRows((old) => (old ?? []).filter((r) => r.id !== dialog.sop.id));
            done("delete", "xoá", dialog.sop);
          }}
        >
          Xoá <b>{dialog.sop.ma_td}</b> – {dialog.sop.ten_sop}?
        </DeleteModal>
      )}
    </Shell>
  );
}
