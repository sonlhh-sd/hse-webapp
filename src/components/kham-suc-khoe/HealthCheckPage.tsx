"use client";

import { Stethoscope } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { canEdit } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import { ErrorBox, Field, Modal } from "../Modal";
import { Shell } from "../Shell";
import styles from "./HealthCheckPage.module.css";

const TABLE = "KhamSucKhoe";

const ROUNDS = [
  { loai: "dinh_ky", title: "Khám sức khoẻ định kỳ", sub: "Định kỳ · 1 năm/lần" },
  { loai: "benh_nghe_1", title: "Khám bệnh nghề nghiệp – Lần 1", sub: "Bệnh nghề nghiệp · 2 đợt/năm" },
  { loai: "benh_nghe_2", title: "Khám bệnh nghề nghiệp – Lần 2", sub: "Bệnh nghề nghiệp · 2 đợt/năm" },
] as const;
type Round = (typeof ROUNDS)[number];

interface HealthRow {
  id: string;
  nam: number | string;
  loai: string;
  tong: number | string | null;
  da_kham: number | string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

const num = (v: unknown) => parseFloat(String(v)) || 0;
const fmt = (n: number) => n.toLocaleString("vi-VN");
const two = (n: number) => String(n).padStart(2, "0");
function dateTime(iso: string): string {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function HealthCheckPage() {
  const { user, loading } = useAuth();
  const [year, setYear] = useState<number | null>(null);
  const [rows, setRows] = useState<HealthRow[]>([]);
  const [status, setStatus] = useState<"syncing" | "ok" | "err">("syncing");
  const [editing, setEditing] = useState<Round | null>(null);

  const load = useCallback(async (y: number) => {
    setStatus("syncing");
    const { data, error } = await supabase.from(TABLE).select("*").eq("nam", y);
    if (error) {
      console.warn("[Khám sức khoẻ] Tải lỗi:", error.message);
      setStatus("err");
      return;
    }
    setRows(data as HealthRow[]);
    setStatus("ok");
  }, []);

  useEffect(() => {
    const y = new Date().getFullYear();
    setYear(y);
    void load(y);
  }, [load]);

  const editable = canEdit(user, "kham-suc-khoe");
  const rowOf = (loai: string) => rows.find((r) => r.loai === loai);

  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <Stethoscope size={22} /> Khám sức khoẻ nghề nghiệp
      </div>
      <div className="page-desc">
        {loading
          ? " "
          : !user
            ? "Bạn đang xem ở chế độ khách."
            : editable
              ? "Bạn có quyền nhập và cập nhật tiến độ khám sức khoẻ."
              : "Bạn chỉ có quyền xem tiến độ khám sức khoẻ."}
      </div>

      <div className={styles.bar}>
        <span className={styles.year}>Năm {year ?? "—"}</span>
        <span className={styles.sync}>
          <span className={`sync-dot ${status} ${styles.dot}`} />
          {status === "syncing" ? "Đang tải…" : status === "ok" ? "Đã đồng bộ" : "Không tải được số liệu"}
          {status === "err" && year && (
            <button className="btn btn-ghost btn-sm" onClick={() => void load(year)}>Thử lại</button>
          )}
        </span>
      </div>

      <div className={styles.grid}>
        {ROUNDS.map((r) => (
          <RoundCard key={r.loai} round={r} row={rowOf(r.loai)} onEdit={editable && status === "ok" ? () => setEditing(r) : undefined} />
        ))}
      </div>

      {editing && user && year && (
        <EditModal
          round={editing}
          year={year}
          row={rowOf(editing.loai)}
          author={user.fullname || user.username}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setRows((old) => [...old.filter((r) => r.id !== saved.id), saved]);
            setEditing(null);
          }}
        />
      )}
    </Shell>
  );
}

function RoundCard({ round, row, onEdit }: { round: Round; row?: HealthRow; onEdit?: () => void }) {
  const total = num(row?.tong);
  const done = num(row?.da_kham);
  const hasData = total > 0;
  const pct = hasData ? (done / total) * 100 : 0;
  const color = !hasData ? "#aab4c6" : pct >= 80 ? "var(--success)" : pct >= 50 ? "var(--warning)" : "var(--accent)";
  const circumference = 2 * Math.PI * 70;

  return (
    <div className={styles.card}>
      <div className={styles.title}>{round.title}</div>
      <div className={styles.sub}>{round.sub}</div>
      <div className={styles.donut}>
        <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true">
          <circle cx="90" cy="90" r="70" fill="none" stroke="#eef1f7" strokeWidth="20" />
          {pct > 0 && (
            <circle
              cx="90" cy="90" r="70" fill="none" stroke={color} strokeWidth="20" strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * circumference} ${circumference}`} transform="rotate(-90 90 90)"
            />
          )}
        </svg>
        <div className={styles.center}>
          <b style={{ color }}>{hasData ? `${Math.round(pct)}%` : "—"}</b>
          <span>hoàn thành</span>
        </div>
      </div>
      {hasData ? (
        <div className={styles.nums}>
          <div><b style={{ color: "var(--success)" }}>{fmt(done)}</b>Đã khám</div>
          <div><b style={{ color: "var(--primary)" }}>{fmt(total)}</b>Tổng cần khám</div>
          <div><b style={{ color: "var(--accent)" }}>{fmt(Math.max(0, total - done))}</b>Còn lại</div>
        </div>
      ) : (
        <div className={styles.empty}>Chưa nhập số liệu</div>
      )}
      {row?.updatedAt && (
        <div className={styles.meta}>
          Cập nhật: {dateTime(row.updatedAt)}{row.updatedBy && ` · bởi ${row.updatedBy}`}
        </div>
      )}
      {onEdit && (
        <button className={`btn btn-sm ${row ? "btn-edit" : "btn-primary"} ${styles.action}`} onClick={onEdit}>
          {row ? "Cập nhật" : "+ Nhập số liệu"}
        </button>
      )}
    </div>
  );
}

interface EditModalProps {
  round: Round;
  year: number;
  row?: HealthRow;
  author: string;
  onClose: () => void;
  onSaved: (row: HealthRow) => void;
}

function EditModal({ round, year, row, author, onClose, onSaved }: EditModalProps) {
  const [total, setTotal] = useState(String(row?.tong ?? ""));
  const [done, setDone] = useState(String(row?.da_kham ?? ""));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const tong = num(total);
    const da_kham = num(done);
    if (tong < 0 || da_kham < 0) return setError("Số lượng không được âm.");
    if (da_kham > tong) return setError("Số đã khám không được lớn hơn tổng số cần khám.");
    setError("");
    setBusy(true);
    try {
      const { data, error: err } = await supabase
        .from(TABLE)
        .upsert({
          id: row?.id ?? crypto.randomUUID(),
          nam: year, loai: round.loai, tong, da_kham,
          updatedBy: author, updatedAt: new Date().toISOString(),
        })
        .select()
        .single();
      if (err) throw err;
      onSaved(data as HealthRow);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`${round.title} – Năm ${year}`} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <Field label="Tổng số người cần khám" type="number" min={0} value={total} onChange={setTotal} placeholder="0" autoFocus />
      <Field label="Số người đã hoàn thành" type="number" min={0} value={done} onChange={setDone} placeholder="0" />
      <p className="muted">Tính đến thời điểm cập nhật. Phần trăm và số còn lại sẽ tự tính.</p>
    </Modal>
  );
}
