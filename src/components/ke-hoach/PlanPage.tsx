"use client";

import { AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { planStatus } from "@/lib/kpi";
import { canEdit } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { fetchAllowOther, fetchUnits, unitNames, unitsOfPage, type UnitRow } from "@/lib/units";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { OkBox } from "../Modal";
import { Shell } from "../Shell";
import {
  byUrgency, daysBetween, fold, hasState, inQuarter, nextOccurrence, PLAN_TABLE, quarterOf, scheduleText, SOON_DAYS,
  startOfToday, stateOf, timingOf, toPlan, type Plan, type PlanKind, type StateKey,
} from "./plan";
import { CompleteModal, PlanDetailModal } from "./PlanModals";
import { PlanEditModal } from "./PlanEditModal";
import styles from "./PlanPage.module.css";

const SLUG = "ke-hoach";
const STATUS_BADGE: Record<string, string> = {
  "Đã hoàn thành": "badge-green", "Đang thực hiện": "badge-orange", "Trễ hạn": "badge-red", "Chưa bắt đầu": "badge-gray",
};

export function PlanPage() {
  const { user } = useAuth();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [allowOther, setAllowOther] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [rows, list, other] = await Promise.all([
        supabase.from(PLAN_TABLE).select("*"), fetchUnits(), fetchAllowOther(SLUG),
      ]);
      if (rows.error) throw rows.error;
      setUnits(list);
      setAllowOther(other);
      setPlans(rows.data.map(toPlan));
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const editable = canEdit(user, SLUG);

  return (
    <Shell>
      <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <CalendarDays size={22} /> Kế hoạch
      </div>
      <div className="page-desc">Quản lý kế hoạch công việc HSE của đơn vị</div>
      {loadError ? (
        <div className={table.error} role="alert">
          Không tải được kế hoạch: {loadError}{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : !plans ? (
        <div className={table.empty}>Đang tải…</div>
      ) : (
        <Content plans={plans} setPlans={setPlans} units={units} allowOther={allowOther} editable={editable} />
      )}
    </Shell>
  );
}

type Dialog =
  | { kind: "add"; loai: PlanKind }
  | { kind: "detail" | "edit" | "complete" | "delete"; plan: Plan }
  | null;

interface ContentProps {
  plans: Plan[];
  setPlans: (update: (old: Plan[] | null) => Plan[]) => void;
  units: UnitRow[];
  allowOther: boolean;
  editable: boolean;
}

function Content({ plans, setPlans, units, allowOther, editable }: ContentProps) {
  const { user } = useAuth();
  const [offset, setOffset] = useState(0);
  const [all, setAll] = useState(false);
  const [state, setState] = useState<StateKey | "">("");
  const [unit, setUnit] = useState("");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setDialog(null), []);

  const names = useMemo(() => unitNames(units), [units]);
  const pageUnits = useMemo(() => unitsOfPage(units, SLUG), [units]);
  const unitOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const u of [...pageUnits, ...plans.flatMap((p) => [p.chuTri, ...p.phoiHop])]) {
      if (u && !seen.has(names.key(u))) seen.set(names.key(u), names.label(u));
    }
    return [...seen];
  }, [pageUnits, plans, names]);

  const today = startOfToday();
  const quarter = quarterOf(today, offset);
  const q = fold(query.trim());
  const matches = (p: Plan) =>
    (all || inQuarter(p, quarter)) &&
    (!unit || [p.chuTri, ...p.phoiHop].some((u) => names.key(u) === unit)) &&
    (!q || [p.name, p.coSo, p.ghiChu, p.chuTri, ...p.phoiHop].some((v) => fold(v).includes(q)));

  const once = plans.filter((p) => p.loai === "mot_lan" && matches(p));
  const count = (key: StateKey) => once.filter((p) => hasState(p, key, today)).length;
  const shown = once.filter((p) => !state || hasState(p, state, today)).sort(byUrgency(today));

  const withNext = (list: Plan[]) =>
    list
      .map((plan) => ({ plan, next: nextOccurrence(plan, today) }))
      .sort((a, b) => (a.next?.getTime() ?? 0) - (b.next?.getTime() ?? 0));
  const recurring = withNext(plans.filter((p) => p.loai === "lap_lai" && matches(p)));

  // Phần nhắc việc không phụ thuộc quý hay bộ lọc đang chọn
  const late = plans.filter((p) => p.loai === "mot_lan" && stateOf(p, today) === "late").sort(byUrgency(today));
  const upcoming = [
    ...plans.filter((p) => p.loai === "mot_lan" && stateOf(p, today) === "soon").sort(byUrgency(today))
      .map((plan) => ({ plan, note: timingOf(plan, today).label })),
    ...withNext(plans.filter((p) => p.loai === "lap_lai"))
      .filter(({ next }) => next && daysBetween(today, next) <= SOON_DAYS)
      .map(({ plan, next }) => ({ plan, note: `Định kỳ · ${dueText(next!, today)}` })),
  ];

  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const report = (action: ActivityEntry["action"], verb: string, p: Plan) => {
    if (user) {
      void logActivity(user, {
        action, module: "Kế hoạch HSE", detail: `đã ${verb} “${p.name}”`,
        ref_table: p.loai === "lap_lai" ? "ke_hoach_lap_lai" : "ke_hoach_mot_lan", ref_id: p.id,
      });
    }
    setNotice(`Đã ${verb} “${p.name}”.`);
    close();
  };
  const saved = (p: Plan, action: ActivityEntry["action"], verb: string) => {
    setPlans((old) => [...(old ?? []).filter((x) => x.id !== p.id), p]);
    report(action, verb, p);
  };
  const pick = (key: StateKey | "") => setState((old) => (old === key ? "" : key));
  const filtered = !!(state || unit || q);
  const author = user ? user.fullname || user.username : "";

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox></div>

      {(late.length > 0 || upcoming.length > 0) && (
        <div className={styles.reminders}>
          {late.length > 0 && (
            <section className={`${styles.reminder} ${styles.isLate}`}>
              <h2><TriangleAlert size={16} /> {late.length} việc trễ hạn</h2>
              {late.map((p) => (
                <button key={p.id} onClick={() => open({ kind: "detail", plan: p })}>
                  <span>{p.name}</span><small>{timingOf(p, today).label} · {names.label(p.chuTri) || "chưa có chủ trì"}</small>
                </button>
              ))}
            </section>
          )}
          {upcoming.length > 0 && (
            <section className={`${styles.reminder} ${styles.isSoon}`}>
              <h2><AlarmClock size={16} /> {upcoming.length} việc đến hạn trong {SOON_DAYS} ngày</h2>
              {upcoming.map(({ plan, note }) => (
                <button key={plan.id} onClick={() => open({ kind: "detail", plan })}>
                  <span>{plan.name}</span><small>{note} · {names.label(plan.chuTri) || "chưa có chủ trì"}</small>
                </button>
              ))}
            </section>
          )}
        </div>
      )}

      <div className={styles.head}>
        <h2>{all ? "Tất cả công việc" : `${quarter.label} (tháng ${quarter.months.join(", ")})`}</h2>
        <div className={styles.nav}>
          {!all && (
            <>
              <button className="btn btn-ghost btn-sm" aria-label="Quý trước" onClick={() => setOffset(offset - 1)}><ChevronLeft size={16} /></button>
              <button className="btn btn-ghost btn-sm" disabled={offset === 0} onClick={() => setOffset(0)}>Quý hiện tại</button>
              <button className="btn btn-ghost btn-sm" aria-label="Quý sau" onClick={() => setOffset(offset + 1)}><ChevronRight size={16} /></button>
            </>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? "Xem theo quý" : "Xem tất cả"}</button>
        </div>
      </div>

      <div className={styles.kpis}>
        <Kpi label="Tổng công việc" value={once.length} on={!state} onClick={() => setState("")} />
        <Kpi
          label="Đã hoàn thành" value={count("done")} tone="done" on={state === "done"} onClick={() => pick("done")}
          note={once.length ? `${Math.round((count("done") * 100) / once.length)}%` : ""}
        />
        <Kpi label="Đang thực hiện" value={count("doing")} tone="doing" on={state === "doing"} onClick={() => pick("doing")} />
        <Kpi label="Chưa bắt đầu" value={count("todo")} on={state === "todo"} onClick={() => pick("todo")} />
        <Kpi label="Trễ hạn" value={count("late")} tone="late" on={state === "late"} onClick={() => pick("late")} />
        <Kpi label="Sắp đến hạn" value={count("soon")} tone="soon" note={`còn ≤ ${SOON_DAYS} ngày`} on={state === "soon"} onClick={() => pick("soon")} />
      </div>

      <div className="toolbar">
        <input
          className={`inp ${table.search}`} type="search" aria-label="Tìm công việc" autoComplete="off"
          placeholder="Tìm theo tên, cơ sở, ghi chú..." value={query} onChange={(e) => setQuery(e.target.value)}
        />
        <select className={`inp ${table.filter}`} aria-label="Lọc theo đơn vị" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">— Tất cả đơn vị —</option>
          {unitOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {filtered && (
          <button className="btn btn-ghost btn-sm" onClick={() => { setState(""); setUnit(""); setQuery(""); }}>Xoá bộ lọc</button>
        )}
        <div className="spacer" />
        {editable && (
          <button className="btn btn-accent" onClick={() => open({ kind: "add", loai: "mot_lan" })}><Plus size={16} /> Thêm công việc</button>
        )}
      </div>

      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead>
            <tr>
              <th>Công việc có kỳ hạn</th><th style={{ width: 130 }}>Tình trạng</th><th style={{ width: 200 }}>Thời gian</th>
              <th style={{ width: 170 }}>Chủ trì</th>{editable && <th style={{ width: 190 }}>Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const status = planStatus(p, today);
              const time = timingOf(p, today);
              return (
                <tr key={p.id}>
                  <NameCell plan={p} partners={p.phoiHop.map(names.label)} onOpen={() => open({ kind: "detail", plan: p })} />
                  <td><span className={`badge ${STATUS_BADGE[status] ?? "badge-gray"}`}>{status}</span></td>
                  <td>
                    <div className={`${styles.time} ${styles[time.tone]}`}>
                      {p.start && `${formatDate(p.start)} – `}{formatDate(p.end)}
                      <i><i style={{ width: `${time.percent}%` }} /></i>
                      <b>{time.label}</b>
                    </div>
                  </td>
                  <td data-label="Chủ trì" className={table.wrap}>{names.label(p.chuTri) || "—"}</td>
                  {editable && (
                    <td className={table.actions}>
                      {status !== "Đã hoàn thành" && (
                        <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "complete", plan: p })}><Check size={14} /> Hoàn thành</button>
                      )}
                      <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", plan: p })}>Sửa</button>
                    </td>
                  )}
                </tr>
              );
            })}
            {!shown.length && <EmptyRow columns={editable ? 5 : 4} filtered={filtered} />}
          </tbody>
        </table>
      </div>

      {!state && (
        <>
          <div className={styles.head}>
            <h2>Công việc định kỳ</h2>
            {editable && (
              <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "add", loai: "lap_lai" })}><Plus size={14} /> Thêm việc định kỳ</button>
            )}
          </div>
          <div className={`table-wrap ${table.list}`}>
            <table>
              <thead>
                <tr>
                  <th>Công việc</th><th style={{ width: 210 }}>Lịch thực hiện</th><th style={{ width: 160 }}>Kỳ tới</th>
                  <th style={{ width: 170 }}>Chủ trì</th>{editable && <th style={{ width: 90 }}>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {recurring.map(({ plan: p, next }) => (
                  <tr key={p.id}>
                    <NameCell plan={p} partners={p.phoiHop.map(names.label)} onOpen={() => open({ kind: "detail", plan: p })} />
                    <td className={table.wrap}><span className={`badge ${next ? "badge-blue" : "badge-red"}`}>{scheduleText(p)}</span></td>
                    <td data-label="Kỳ tới">
                      {next ? <>{formatDate(isoOf(next))}<span className={table.sub}>{dueText(next, today)}</span></> : "—"}
                    </td>
                    <td data-label="Chủ trì" className={table.wrap}>{names.label(p.chuTri) || "—"}</td>
                    {editable && (
                      <td className={table.actions}>
                        <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", plan: p })}>Sửa</button>
                      </td>
                    )}
                  </tr>
                ))}
                {!recurring.length && <EmptyRow columns={editable ? 5 : 4} filtered={filtered} />}
              </tbody>
            </table>
          </div>
        </>
      )}

      {dialog?.kind === "detail" && (
        <PlanDetailModal
          plan={dialog.plan} names={names} today={today} editable={editable} onClose={close}
          onEdit={() => open({ kind: "edit", plan: dialog.plan })}
          onComplete={() => open({ kind: "complete", plan: dialog.plan })}
          onDelete={() => open({ kind: "delete", plan: dialog.plan })}
        />
      )}
      {editable && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <PlanEditModal
          loai={dialog.kind === "add" ? dialog.loai : dialog.plan.loai} plan={dialog.kind === "edit" ? dialog.plan : undefined}
          author={author} units={pageUnits} names={names} allowOther={allowOther} onClose={close}
          onSaved={(p) => (dialog.kind === "edit" ? saved(p, "update", "cập nhật") : saved(p, "create", "thêm"))}
        />
      )}
      {editable && dialog?.kind === "complete" && (
        <CompleteModal plan={dialog.plan} author={author} onClose={close} onSaved={(p) => saved(p, "complete", "hoàn thành")} />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá công việc" table={PLAN_TABLE} id={dialog.plan.id} onClose={close}
          onDeleted={() => {
            setPlans((old) => (old ?? []).filter((x) => x.id !== dialog.plan.id));
            report("delete", "xoá", dialog.plan);
          }}
        >
          Xoá <b>{dialog.plan.name}</b>?
        </DeleteModal>
      )}
    </>
  );
}

const isoOf = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

function dueText(date: Date, today: Date): string {
  const days = daysBetween(today, date);
  return days === 0 ? "Hôm nay" : `Còn ${days} ngày`;
}

function NameCell({ plan, partners, onOpen }: { plan: Plan; partners: string[]; onOpen: () => void }) {
  return (
    <td className={table.name}>
      <button className={styles.name} onClick={onOpen}>{plan.name}</button>
      {plan.coSo && <span className={table.sub}>Cơ sở: {plan.coSo}</span>}
      {partners.length > 0 && <span className={table.sub}>Phối hợp: {partners.join(", ")}</span>}
    </td>
  );
}

function EmptyRow({ columns, filtered }: { columns: number; filtered: boolean }) {
  return (
    <tr>
      <td colSpan={columns} className={table.empty}>
        {filtered ? "Không có công việc nào khớp với bộ lọc." : "Chưa có công việc nào trong khoảng thời gian này."}
      </td>
    </tr>
  );
}

interface KpiProps {
  label: string;
  value: number;
  note?: string;
  tone?: StateKey;
  on: boolean;
  onClick: () => void;
}

function Kpi({ label, value, note, tone, on, onClick }: KpiProps) {
  return (
    <button className={`${styles.kpi} ${tone ? styles[tone] : ""} ${on ? styles.on : ""}`} aria-pressed={on} onClick={onClick}>
      <span>{label}</span><b>{value}</b><small>{note}</small>
    </button>
  );
}
