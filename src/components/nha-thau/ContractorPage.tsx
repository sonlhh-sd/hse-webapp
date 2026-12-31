"use client";

import { HardHat, Phone, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { canEdit } from "@/lib/profile";
import { supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { OkBox } from "../Modal";
import { Shell } from "../Shell";
import {
  byEndDate, CONTRACTOR_TABLE, contractStatus, daysText, phoneNumbers, PUBLIC_COLUMNS, STATUSES,
  type Contractor, type StatusKey,
} from "./contractor";
import { ContractorModal } from "./ContractorModal";

const SLUG = "quan-ly-nha-thau";

type Dialog = { kind: "add" } | { kind: "edit" | "delete"; row: Contractor } | null;

export function ContractorPage() {
  const { user, loading } = useAuth();
  const [rows, setRows] = useState<Contractor[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [status, setStatus] = useState<StatusKey | "">("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const signedIn = !!user;

  const load = useCallback(async () => {
    setLoadError("");
    const { data, error } = await supabase.from(CONTRACTOR_TABLE).select(signedIn ? "*" : PUBLIC_COLUMNS);
    if (error) setLoadError(error.message);
    else setRows((data as unknown as Contractor[]).sort(byEndDate));
  }, [signedIn]);

  useEffect(() => {
    // Trang cũ từng lưu cả số điện thoại đầu mối vào máy, kể cả máy của khách
    localStorage.removeItem("hse_nha_thau");
  }, []);

  useEffect(() => {
    if (loading) return;
    setRows(null);
    void load();
  }, [loading, load]);

  const areas = useMemo(
    () => [...new Set((rows ?? []).map((r) => r.khu_vuc?.trim()).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b, "vi")),
    [rows],
  );

  const today = new Date();
  const q = query.trim().toLowerCase();
  const visible = (rows ?? []).filter(
    (r) =>
      (!area || r.khu_vuc?.trim() === area) &&
      (!status || contractStatus(r.hd_ket_thuc, today).key === status) &&
      (!q || [r.ten_nha_thau, r.hang_muc, r.lh_ho_ten, r.lh_sdt].some((v) => v?.toLowerCase().includes(q))),
  );

  const editable = canEdit(user, SLUG);
  const columns = 5 + (signedIn ? 1 : 0) + (editable ? 1 : 0);
  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const close = useCallback(() => setDialog(null), []);

  const done = (action: ActivityEntry["action"], verb: string, row: Contractor) => {
    if (user) {
      void logActivity(user, {
        action, module: "Quản lý nhà thầu", detail: `đã ${verb} nhà thầu “${row.ten_nha_thau ?? ""}”`,
        ref_table: "nha_thau", ref_id: row.id,
      });
    }
    setNotice(`Đã ${verb} ${row.ten_nha_thau ?? "nhà thầu"}.`);
    close();
  };

  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <HardHat size={22} /> Quản lý nhà thầu
      </div>
      <div className="page-desc">
        {loading
          ? " "
          : !user
            ? "Bạn đang xem ở chế độ khách. Đăng nhập để xem đầu mối liên hệ."
            : editable
              ? "Bạn có quyền thêm, chỉnh sửa và xoá nhà thầu."
              : "Bạn chỉ có quyền xem danh sách nhà thầu."}
      </div>

      <OkBox>{notice}</OkBox>

      <div className="toolbar">
        <input
          className={`inp ${table.search}`} type="search" aria-label="Tìm nhà thầu" autoComplete="off"
          placeholder="Tìm theo tên hoặc hạng mục..." value={query} onChange={(e) => setQuery(e.target.value)}
        />
        <select className={`inp ${table.filter}`} aria-label="Lọc theo khu vực" value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">— Tất cả khu vực —</option>
          {areas.map((a) => <option key={a}>{a}</option>)}
        </select>
        <select
          className={`inp ${table.filter}`} aria-label="Lọc theo trạng thái hợp đồng"
          value={status} onChange={(e) => setStatus(e.target.value as StatusKey | "")}
        >
          <option value="">— Tất cả trạng thái —</option>
          {Object.entries(STATUSES).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
        </select>
        <div className="spacer" />
        {editable && rows && (
          <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm nhà thầu</button>
        )}
      </div>

      {loadError ? (
        <div className={table.error} role="alert">
          Không tải được danh sách nhà thầu: {loadError}{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : (
        <div className={`table-wrap ${table.list}`}>
          <table>
            <thead>
              <tr>
                <th>Tên nhà thầu</th>
                <th>Khu vực thuê</th>
                <th>Hạng mục thuê</th>
                {signedIn && <th>Đầu mối liên hệ</th>}
                <th>Thời hạn hợp đồng</th>
                <th>Trạng thái</th>
                {editable && <th style={{ width: 130 }}>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const st = contractStatus(r.hd_ket_thuc, today);
                return (
                  <tr key={r.id}>
                    <td className={table.name}>{r.ten_nha_thau}</td>
                    <td data-label="Khu vực">{r.khu_vuc || "—"}</td>
                    <td data-label="Hạng mục" className={table.lines}>{r.hang_muc || "—"}</td>
                    {signedIn && (
                      <td data-label="Liên hệ">
                        {r.lh_ho_ten || "—"}
                        {r.lh_chuc_danh && <span className={table.sub}>{r.lh_chuc_danh}</span>}
                        {phoneNumbers(r.lh_sdt).map((p) => (
                          <a key={p.text} href={`tel:${p.tel}`} style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--brand)" }}>
                            <Phone size={13} /> {p.text}
                          </a>
                        ))}
                      </td>
                    )}
                    <td data-label="Hợp đồng">
                      {r.hd_bat_dau || r.hd_ket_thuc ? `${formatDate(r.hd_bat_dau)} → ${formatDate(r.hd_ket_thuc)}` : "—"}
                      {r.ghi_chu && <span className={`${table.sub} ${table.lines}`}>{r.ghi_chu}</span>}
                    </td>
                    <td>
                      <span className={`badge ${STATUSES[st.key].badge}`}>{STATUSES[st.key].label}</span>
                      {st.days !== null && <span className={table.sub}>{daysText(st.days)}</span>}
                    </td>
                    {editable && (
                      <td className={table.actions}>
                        <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", row: r })}>Sửa</button>
                        <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", row: r })}>Xoá</button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={columns} className={table.empty}>
                    {!rows ? "Đang tải…" : rows.length ? "Không có nhà thầu nào khớp với bộ lọc." : "Chưa có nhà thầu nào."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editable && user && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <ContractorModal
          author={user.fullname || user.username}
          row={dialog.kind === "edit" ? dialog.row : undefined}
          onClose={close}
          onSaved={(saved) => {
            setRows((old) => [...(old ?? []).filter((r) => r.id !== saved.id), saved].sort(byEndDate));
            if (dialog.kind === "edit") done("update", "cập nhật", saved);
            else done("create", "thêm", saved);
          }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá nhà thầu" table={CONTRACTOR_TABLE} id={dialog.row.id} onClose={close}
          onDeleted={() => {
            setRows((old) => (old ?? []).filter((r) => r.id !== dialog.row.id));
            done("delete", "xoá", dialog.row);
          }}
        >
          Xoá <b>{dialog.row.ten_nha_thau}</b>?
        </DeleteModal>
      )}
    </Shell>
  );
}
