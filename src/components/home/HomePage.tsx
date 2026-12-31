"use client";

import { CalendarDays, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import {
  incidentsInYear, planStatus, planSummary, safeHours,
  type HoursRow, type IncidentRow, type Kpi, type PlanRow,
} from "@/lib/kpi";
import { writeCache, writePlanLinks } from "@/lib/legacy-cache";
import { hrefOfSlug, MENU, type MenuItem } from "@/lib/menu";
import { canEdit, type Profile } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { useAuth } from "../AuthProvider";
import { Shell } from "../Shell";
import { ActivityFeed } from "./ActivityFeed";
import styles from "./HomePage.module.css";
import { MissingInspections } from "./MissingInspections";

interface Kpis {
  hours?: Kpi;
  incidents?: Kpi;
  plan?: Kpi;
}

const FAILED: Kpi = { value: "—", sub: "Không tải được số liệu", tone: "" };

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function loadIncidentKpis(): Promise<Kpis> {
  const [inc, hrs] = await Promise.all([
    supabase.from("TaiNan-SuCo_SuKien").select("id,loai,thoiGian"), // khách chỉ đọc được 3 cột này
    supabase.from("TaiNan-SuCo_GioCong").select("*"),
  ]);
  if (inc.error) throw inc.error;
  if (hrs.error) throw hrs.error;
  const incidents = inc.data as IncidentRow[];
  const today = startOfToday();
  return {
    hours: safeHours(incidents, hrs.data as HoursRow[], today),
    incidents: incidentsInYear(incidents, today),
  };
}

async function loadPlanKpi(): Promise<Kpis> {
  const { data, error } = await supabase.from("KeHoach").select("*");
  if (error) throw error;
  const rows = data as PlanRow[];
  const once = rows.filter((r) => r.loai === "mot_lan");
  const recurring = rows.filter((r) => r.loai === "lap_lai");
  const today = startOfToday();
  if (once.length) writeCache("hse_ke_hoach_mot_lan", once);
  if (recurring.length) writeCache("hse_ke_hoach_lap_lai", recurring);
  writePlanLinks(once, recurring, (r) => planStatus(r, today));
  return { plan: planSummary(once, today) };
}

export function HomePage() {
  const { user, loading, openLogin } = useAuth();
  const [kpis, setKpis] = useState<Kpis>({});

  useEffect(() => {
    // Dấu trang cũ dạng /#sop → mở đúng trang
    const target = hrefOfSlug(location.hash.slice(1));
    if (target) {
      location.replace(target);
      return;
    }
    const show = (task: Promise<Kpis>, fallback: Kpis) =>
      task
        .catch((e) => {
          console.warn("[Tổng quan] Tải số liệu lỗi:", errorMessage(e));
          return fallback;
        })
        .then((k) => setKpis((old) => ({ ...old, ...k })));
    void show(loadIncidentKpis(), { hours: FAILED, incidents: FAILED });
    void show(loadPlanKpi(), { plan: FAILED });
  }, []);

  return (
    <Shell home>
      <div className={user ? styles.withFeed : undefined}>
        <section className="hero">
          <div className="hero-brand">
            <img className="hero-logo" src="/assets/vsp-logo-full.png" alt="Vietsovpetro — Giữ lửa cho Tương lai" />
            <div className="hero-text">
              <div className="hero-kicker">An toàn · Sức khoẻ · Môi trường</div>
              <div className="hero-org">
                <b>Xí nghiệp Dịch vụ Cảng và Cung ứng vật tư thiết bị</b>
                Liên doanh Việt - Nga Vietsovpetro
              </div>
              <div className="hero-greet">
                {user ? (
                  <>Xin chào <b>{user.fullname || user.username}</b></>
                ) : loading ? (
                  " "
                ) : (
                  <><button className={styles.link} onClick={openLogin}>Đăng nhập</button> để thao tác và nhập liệu.</>
                )}
              </div>
            </div>
          </div>
          <div className="hero-kpis">
            <KpiTile href="/tai-nan-su-co.html" icon={Clock} label="Giờ công lao động an toàn" kpi={kpis.hours} />
            <KpiTile href="/tai-nan-su-co.html" icon={TriangleAlert} label="Tai nạn · Sự cố trong năm" kpi={kpis.incidents} />
            <KpiTile href="/ke-hoach.html" icon={CalendarDays} label="Kế hoạch đang thực hiện" kpi={kpis.plan} />
          </div>
        </section>

        {user && <MissingInspections user={user} />}

        <div className="launcher">
          <Launcher title="Theo dõi & Báo cáo" group="theo-doi" user={user} guest={!user && !loading} />
          <Launcher title="Ứng dụng nghiệp vụ" group="ung-dung" user={user} guest={!user && !loading} />
        </div>
      </div>
      {user && <ActivityFeed />}
    </Shell>
  );
}

function KpiTile({ href, icon: Icon, label, kpi }: { href: string; icon: LucideIcon; label: string; kpi?: Kpi }) {
  return (
    <a className={kpi?.tone ? `kpi kpi-${kpi.tone}` : "kpi"} href={href}>
      <span className="kpi-ic"><Icon size={20} /></span>
      <span className="kpi-body">
        <span className="kpi-lbl">{label}</span>
        <span className="kpi-val">{kpi?.value ?? "—"}{kpi?.unit && <small> {kpi.unit}</small>}</span>
        <span className="kpi-sub">{kpi?.sub ?? "Đang tải…"}</span>
      </span>
    </a>
  );
}

function Launcher({ title, group, user, guest }: { title: string; group: MenuItem["group"]; user: Profile | null; guest: boolean }) {
  const app = group === "ung-dung";
  return (
    <div className="launch-sec">
      <div className={`launch-h ${app ? "red" : "navy"}`}><span className="bar" />{title}</div>
      <div className="tile-grid">
        {MENU.filter((m) => m.group === group).map(({ slug, href, title: label, icon: Icon, loginRequired }) => (
          <a key={slug} className={app ? "tile tile-app" : "tile"} href={href}>
            <span className="tile-ic"><Icon size={26} /></span>
            <span className="tile-lbl">{label}</span>
            {user && !canEdit(user, slug) && <span className="tile-tag">chỉ xem</span>}
            {guest && loginRequired && <span className="tile-tag">cần đăng nhập</span>}
          </a>
        ))}
      </div>
    </div>
  );
}
