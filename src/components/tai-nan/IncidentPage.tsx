"use client";

import { AlarmClock, Plus, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { canEdit, type Profile } from "@/lib/profile";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoginRequired } from "../LoginRequired";
import { ErrorBox, OkBox } from "../Modal";
import { Shell } from "../Shell";
import { HoursSection } from "./HoursSection";
import {
  anchorChange, byNewest, HOURS_TABLE, INCIDENT_TABLE, isLate, isoDay, parseList, toIncident, TYPES, yearOf,
  type HoursRecord, type Incident, type IncidentType, type Otm,
} from "./incident";
import { IncidentCard } from "./IncidentCard";
import { IncidentModal } from "./IncidentModal";
import styles from "./IncidentPage.module.css";

export function IncidentPage() {
  const { user, loading } = useAuth();
  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <TriangleAlert size={22} /> Tai nạn - Sự cố
      </div>
      <div className="page-desc">
        Theo dõi giờ công lao động an toàn và ghi nhận các tai nạn lao động, sự cố kỹ thuật nghiêm trọng.
      </div>
      {!loading && !user && (
        <LoginRequired>Trang này có thông tin cá nhân của người bị nạn, cần đăng nhập để xem.</LoginRequired>
      )}
      {user && <Content user={user} />}
    </Shell>
  );
}

type Dialog = { kind: "add" } | { kind: "edit" | "delete"; row: Incident } | null;

function Content({ user }: { user: Profile }) {
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [hours, setHours] = useState<HoursRecord[]>([]);
  const [loadError, setLoadError] = useState("");
  const [year, setYear] = useState("");
  const [type, setType] = useState<IncidentType | "">("");
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [scrollTo, setScrollTo] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    const [inc, hrs] = await Promise.all([
      supabase.from(INCIDENT_TABLE).select("*"),
      supabase.from(HOURS_TABLE).select("*"),
    ]);
    const failed = inc.error ?? hrs.error;
    if (failed) {
      setLoadError(failed.message);
      return;
    }
    setIncidents((inc.data ?? []).map(toIncident).sort(byNewest));
    setHours(hrs.data as HoursRecord[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!scrollTo) return;
    document.getElementById(`vu-${scrollTo}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollTo("");
  }, [scrollTo]);

  const close = useCallback(() => setDialog(null), []);

  if (loadError) {
    return (
      <div className={table.error} role="alert">
        Không tải được dữ liệu: {loadError}{" "}
        <button className="btn btn-ghost btn-sm" onClick={() => void load()}>Thử lại</button>
      </div>
    );
  }
  if (!incidents) return <div className={table.empty}>Đang tải…</div>;

  const editable = canEdit(user, "tai-nan-su-co");
  const author = user.fullname || user.username;
  const today = isoDay(new Date());
  const years = [...new Set(incidents.map(yearOf).filter(Boolean))];
  const visible = incidents.filter((r) => (!year || yearOf(r) === year) && (!type || r.loai === type));
  const late = incidents.flatMap((r) => r.otms.filter((o) => isLate(o, today)).map((otm) => ({ incident: r, otm })));

  const open = (d: Dialog) => {
    setNotice("");
    setError("");
    setDialog(d);
  };
  const report = (action: ActivityEntry["action"], detail: string, ref_table: string, ref_id: string) => {
    void logActivity(user, { action, module: "Tai nạn - Sự cố", detail: `đã ${detail}`, ref_table, ref_id });
    setNotice(`Đã ${detail}.`);
  };
  const replace = (saved: Incident) =>
    setIncidents((old) => [...(old ?? []).filter((r) => r.id !== saved.id), saved].sort(byNewest));
  const toggle = (id: string) =>
    setOpenIds((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const show = (id: string) => {
    setYear("");
    setType("");
    setOpenIds((old) => new Set(old).add(id));
    setScrollTo(id);
  };

  const completeOtm = async (row: Incident, otm: Otm) => {
    setNotice("");
    setError("");
    try {
      // Đọc lại danh sách mới nhất để không ghi đè thay đổi của người khác
      const fresh = await supabase.from(INCIDENT_TABLE).select("otms").eq("id", row.id).maybeSingle();
      if (fresh.error) throw fresh.error;
      if (!fresh.data) throw new Error(ROW_GONE);
      const otms = parseList<Otm>(fresh.data.otms);
      const target = otms.find((o) => o.noiDung === otm.noiDung && o.thoiHan === otm.thoiHan && o.tinhTrang === otm.tinhTrang);
      if (!target) throw new Error("OTM này vừa được người khác sửa. Hãy tải lại trang.");
      target.tinhTrang = "da_hoan_thanh";
      const { data, error: err } = await supabase
        .from(INCIDENT_TABLE)
        .update({ otms, updatedAt: new Date().toISOString(), updatedBy: author })
        .eq("id", row.id)
        .select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      replace(toIncident(data[0]));
      report("update", `hoàn thành một OTM của “${row.ten ?? ""}”`, "tnsc_su_kien", row.id);
    } catch (e) {
      setError(`Chưa cập nhật được OTM: ${errorMessage(e)}`);
    }
  };

  return (
    <>
      <div className={styles.notice}>
        <OkBox>{notice}</OkBox>
        <ErrorBox>{error}</ErrorBox>
      </div>

      {late.length > 0 && (
        <section className={styles.late}>
          <b><AlarmClock size={16} /> {late.length} OTM trễ hạn</b>
          <ul>
            {late.map(({ incident, otm }, i) => (
              <li key={i}>
                <button onClick={() => show(incident.id)}>
                  <span>{otm.noiDung}</span>
                  <small>Hạn {formatDate(otm.thoiHan)} · {incident.ten}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <HoursSection
        incidents={incidents} hours={hours} author={author} editable={editable}
        onSaved={(saved, label) => {
          setError("");
          setHours((old) => [...old.filter((h) => h.id !== saved.id), saved]);
          report("update", `nhập giờ công ${label}`, "tnsc_gio_cong", saved.id);
        }}
      />

      <h2 className={styles.heading}>Ghi nhận tai nạn - sự cố</h2>
      <div className="toolbar">
        <select className={`inp ${table.filter}`} aria-label="Lọc theo năm" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">— Tất cả các năm —</option>
          {years.map((y) => <option key={y} value={y}>Năm {y}</option>)}
        </select>
        <select className={`inp ${table.filter}`} aria-label="Lọc theo loại" value={type} onChange={(e) => setType(e.target.value as IncidentType | "")}>
          <option value="">— Tất cả các loại —</option>
          {Object.entries(TYPES).map(([key, t]) => <option key={key} value={key}>{t.label}</option>)}
        </select>
        <div className="spacer" />
        {editable && (
          <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm tai nạn / sự cố</button>
        )}
      </div>

      {visible.map((r) => (
        <IncidentCard
          key={r.id} incident={r} today={today} open={openIds.has(r.id)} editable={editable}
          onToggle={() => toggle(r.id)}
          onEdit={() => open({ kind: "edit", row: r })}
          onDelete={() => open({ kind: "delete", row: r })}
          onCompleteOtm={(otm) => completeOtm(r, otm)}
        />
      ))}
      {!visible.length && (
        <div className={table.empty}>
          {incidents.length ? "Không có vụ nào khớp với bộ lọc." : "Chưa có tai nạn / sự cố nào được ghi nhận."}
        </div>
      )}

      {editable && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <IncidentModal
          author={author} all={incidents} row={dialog.kind === "edit" ? dialog.row : undefined} onClose={close}
          onSaved={(saved) => {
            replace(saved);
            if (dialog.kind === "edit") report("update", `cập nhật “${saved.ten ?? ""}”`, "tnsc_su_kien", saved.id);
            else report("create", `ghi nhận “${saved.ten ?? ""}”`, "tnsc_su_kien", saved.id);
            close();
          }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá tai nạn / sự cố" table={INCIDENT_TABLE} id={dialog.row.id} onClose={close}
          onDeleted={() => {
            setIncidents((old) => (old ?? []).filter((r) => r.id !== dialog.row.id));
            report("delete", `xoá “${dialog.row.ten ?? ""}”`, "tnsc_su_kien", dialog.row.id);
            close();
          }}
        >
          Xoá <b>{dialog.row.ten}</b> cùng thông tin nạn nhân và OTM kèm theo?{" "}
          <b>{anchorChange(incidents, incidents.filter((r) => r.id !== dialog.row.id))}</b>
        </DeleteModal>
      )}
    </>
  );
}
