"use client";

import { Bell, Camera, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { hrefOfSlug } from "@/lib/menu";
import { initials, ROLE_COLOR, type Role } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import styles from "./HomePage.module.css";

const MAX_ITEMS = 20;

interface Activity {
  id: number | string;
  username: string | null;
  fullname: string | null;
  avatar_url: string | null;
  role: string | null;
  action: string | null;
  module: string | null;
  detail: string | null;
  ref_table: string | null;
  created_at: string;
}

/** Bảng được ghi nhật ký → trang mở khi bấm vào hoạt động */
const PAGE_OF_TABLE: Record<string, string> = {
  ke_hoach_mot_lan: "ke-hoach",
  ke_hoach_lap_lai: "ke-hoach",
  pccc_devices: "bao-chay-tu-dong",
  pccc_errors: "bao-chay-tu-dong",
  pccc_confirms: "bao-chay-tu-dong",
  hl_nhansu: "huan-luyen-dao-tao",
  sop: "sop",
  nha_thau: "quan-ly-nha-thau",
  moi_truong: "moi-truong",
  tnsc_su_kien: "tai-nan-su-co",
  tnsc_gio_cong: "tai-nan-su-co",
  thiet_bi: "quan-ly-thiet-bi",
  kiem_tra: "kiem-tra-cac-cap",
  tap_the_xuat_sac: "tap-the-xuat-sac",
  phieu_requests: "cap-phat-bhld",
  cap_phat_tien_trinh: "cap-phat-bhld",
  nhanvien: "cap-phat-bhld",
};

function relativeTime(iso: string): string {
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 45) return "vừa xong";
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  if (s < 172800) return "hôm qua";
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function Avatar({ url, name, role }: { url: string | null; name: string; role: string | null }) {
  if (url) return <img className={styles.avatar} src={url} alt="" />;
  return (
    <span className={styles.avatar} style={{ background: ROLE_COLOR[role as Role] ?? ROLE_COLOR.user }}>
      {initials(name)}
    </span>
  );
}

function Item({ a }: { a: Activity }) {
  // Nhật ký cũ còn mang tên module trước khi đổi
  const legacy = a.module === "PCCC & CNCH";
  const moduleName = legacy ? "Báo cáo HTBCTĐ" : a.module;
  const detail = legacy ? a.detail?.replace(/\s*HTBCTĐ\s*$/, "") : a.detail;
  const name = a.fullname || a.username || "Người dùng";
  const href = a.ref_table ? hrefOfSlug(PAGE_OF_TABLE[a.ref_table] ?? "") : null;
  const body = (
    <>
      <Avatar url={a.avatar_url} name={name} role={a.role} />
      <div>
        <b>{name}</b> {detail || a.action} · <span className={styles.module}>{moduleName}</span>
        <small>{relativeTime(a.created_at)}</small>
      </div>
    </>
  );
  return href ? <a className={styles.item} href={href}>{body}</a> : <div className={styles.item}>{body}</div>;
}

export function ActivityFeed() {
  const { user, reload } = useAuth();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("activity_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(MAX_ITEMS);
    if (err) {
      console.warn("[Hoạt động] Tải lỗi:", err.message);
      setItems((old) => old ?? []);
      return;
    }
    setItems(data as Activity[]);
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel("hse_activity_feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_log" }, (p) =>
        setItems((old) => [p.new as Activity, ...(old ?? [])].slice(0, MAX_ITEMS)),
      )
      .subscribe();
    // Bù các sự kiện bị rớt khi máy ngủ
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const uploadAvatar = async (file: File) => {
    if (!user) return;
    setError("");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${user.id}/avatar_${Date.now()}.${ext}`;
      const bucket = supabase.storage.from("avatars");
      const up = await bucket.upload(path, file, { upsert: true, contentType: file.type || "image/png" });
      if (up.error) throw up.error;
      const { error: err } = await supabase
        .from("profiles")
        .update({ avatar_url: bucket.getPublicUrl(path).data.publicUrl })
        .eq("id", user.id);
      if (err) throw err;
      await reload();
    } catch (e) {
      setError(`Lỗi tải ảnh: ${errorMessage(e)}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <aside className={open ? `${styles.feed} ${styles.open}` : styles.feed} aria-label="Hoạt động gần đây">
        <div className={styles.feedHead}>
          Hoạt động gần đây
          <button className={styles.close} aria-label="Đóng" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        {user && (
          <div className={styles.me}>
            <Avatar url={user.avatar_url} name={user.fullname || user.username} role={user.role} />
            <div><b>{user.fullname || user.username}</b><small>Ảnh đại diện của bạn</small></div>
            <label>
              <Camera size={14} /> {uploading ? "Đang tải" : "Ảnh"}
              <input
                type="file" accept="image/*" disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void uploadAvatar(f);
                }}
              />
            </label>
          </div>
        )}
        {error && <div className={styles.error} role="alert">{error}</div>}
        <div className={styles.list}>
          {items?.map((a) => <Item key={a.id} a={a} />)}
          {!items?.length && <div className={styles.empty}>{items ? "Chưa có hoạt động nào." : "Đang tải…"}</div>}
        </div>
      </aside>
      {!open && (
        <button className={styles.bell} aria-label="Hoạt động gần đây" onClick={() => setOpen(true)}><Bell size={20} /></button>
      )}
    </>
  );
}
