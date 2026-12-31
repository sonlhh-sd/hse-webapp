"use client";

import { FileSpreadsheet, GraduationCap, Plus, UsersRound } from "lucide-react";
import { useCallback, useState } from "react";
import { logActivity } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { canEdit, type Profile } from "@/lib/profile";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { fetchUnits, unitNames, unitsOfPage, type UnitNames, type UnitRow } from "@/lib/units";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoadState } from "../LoadState";
import { LoginRequired } from "../LoginRequired";
import { ErrorBox, OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import { BatchBar } from "./BatchBar";
import { PersonModal } from "./PersonModal";
import { RuleModal } from "./RuleModal";
import {
  COURSES, fold, isFuture, nextDate, PEOPLE_TABLE, RULES_TABLE, rulesOf, STATE_BADGE, STATE_TEXT, stateOf, toPerson, TRAINING_PAGE,
  type Course, type Person, type Rule, type State,
} from "./training";
import styles from "./TrainingPage.module.css";

interface Data {
  people: Person[];
  rules: Record<string, Rule>;
  units: UnitRow[];
}

async function loadData(): Promise<Data> {
  const [people, rules, units] = await Promise.all([
    supabase.from(PEOPLE_TABLE).select("*"), supabase.from(RULES_TABLE).select("*"), fetchUnits(),
  ]);
  return { people: unwrap(people).map(toPerson), rules: rulesOf(unwrap(rules)), units };
}

export function TrainingPage() {
  const { user, loading } = useAuth();
  return (
    <Shell>
      <PageTitle icon={GraduationCap} title="Huấn luyện - Đào tạo">Theo dõi thời hạn huấn luyện an toàn của người lao động.</PageTitle>
      {!loading && !user && <LoginRequired>Hồ sơ huấn luyện có thông tin cá nhân, cần đăng nhập để xem.</LoginRequired>}
      {user && <Training user={user} />}
    </Shell>
  );
}

function Training({ user }: { user: Profile }) {
  const { data, setData, error, reload } = useLoad(loadData);
  const [course, setCourse] = useState(COURSES[0]);
  const [query, setQuery] = useState("");
  const [exportError, setExportError] = useState("");
  if (!data) return <LoadState error={error} retry={() => void reload()} />;

  const names = unitNames(data.units);
  const pageUnits = unitsOfPage(data.units, TRAINING_PAGE);
  /** Xếp theo thứ tự đơn vị trong danh mục, rồi thứ tự trong đơn vị */
  const inCourse = (key: string) => {
    const rank = pageUnits.map(names.key);
    const at = (p: Person) => { const i = rank.indexOf(names.key(p.unit)); return i < 0 ? rank.length : i; };
    return data.people.filter((p) => p.course === key).sort((a, b) =>
      at(a) - at(b) || a.unit.localeCompare(b.unit, "vi") || (a.sort ?? 1e9) - (b.sort ?? 1e9) || a.createdAt.localeCompare(b.createdAt));
  };

  const exportExcel = async () => {
    setExportError("");
    try {
      const { downloadExcel, num, text } = await import("@/lib/excel");
      await downloadExcel("HuanLuyen_HSE", COURSES.map((c) => ({
        name: c.title,
        title: `DANH SÁCH HUẤN LUYỆN ${c.title.toUpperCase()}`,
        header: ["STT", "Họ và tên", "Danh số", "Chức danh", "Đơn vị", ...(c.subTypes ? ["Loại"] : []), "Ngày huấn luyện gần nhất", "Ngày huấn luyện tiếp theo", "Trạng thái", "Ghi chú"],
        widths: [6, 28, 12, 28, 28, ...(c.subTypes ? [12] : []), 16, 16, 16, 26],
        rows: inCourse(c.key).map((p, i) => [
          num(i + 1), text(p.name), text(p.pid), text(p.title), text(names.label(p.unit)), ...(c.subTypes ? [text(p.subType)] : []),
          text(p.last ? formatDate(p.last) : ""), text(p.last ? formatDate(nextDate(p.last, data.rules[c.key].months)) : ""),
          text(STATE_TEXT[stateOf(p, data.rules[c.key])]), text(p.note),
        ]),
      })));
    } catch (e) {
      setExportError(`Không xuất được Excel: ${errorMessage(e)}`);
    }
  };

  return (
    <>
      <div className="toolbar">
        <input
          className={`inp ${styles.lookup}`} type="search" aria-label="Tra cứu người lao động" placeholder="Tra cứu theo tên hoặc danh số, xem mọi khoá..."
          value={query} onChange={(e) => setQuery(e.target.value)}
        />
        <div className="spacer" />
        <button className="btn btn-ghost" onClick={() => void exportExcel()}><FileSpreadsheet size={16} /> Xuất Excel cả 6 khoá</button>
      </div>
      <ErrorBox>{exportError}</ErrorBox>
      {query.trim() ? (
        <Lookup query={query} data={data} names={names} />
      ) : (
        <>
          <div className={styles.tabs} role="tablist">
            {COURSES.map((c) => <button key={c.key} role="tab" aria-selected={c === course} onClick={() => setCourse(c)}>{c.title}</button>)}
          </div>
          <CourseTab
            key={course.key} course={course} people={inCourse(course.key)} rule={data.rules[course.key]} names={names} pageUnits={pageUnits} user={user}
            setPeople={(update) => setData((old) => old && { ...old, people: update(old.people) })}
            setRule={(rule) => setData((old) => old && { ...old, rules: { ...old.rules, [course.key]: rule } })}
          />
        </>
      )}
    </>
  );
}

/** Mọi khoá học của từng người khớp tên hoặc danh số */
function Lookup({ query, data, names }: { query: string; data: Data; names: UnitNames }) {
  const q = fold(query);
  const matched = new Set(data.people.filter((p) => fold(p.name).includes(q) || fold(p.pid).includes(q)).map((p) => fold(p.pid)));
  const groups = [...matched].map((pid) => data.people.filter((p) => fold(p.pid) === pid)).sort((a, b) => a[0].name.localeCompare(b[0].name, "vi"));
  const shown = groups.slice(0, 50);

  return (
    <>
      <p className="muted">{groups.length ? `Tìm thấy ${groups.length} người${groups.length > shown.length ? `, đang hiện ${shown.length}. Gõ thêm để thu hẹp` : ""}.` : "Không tìm thấy ai phù hợp."}</p>
      {shown.map((list) => (
        <article key={list[0].pid} className={`card ${styles.person}`}>
          <h3>{list[0].name}</h3>
          <p className="muted">Danh số {list[0].pid} · {list[0].title} · {names.label(list[0].unit)}</p>
          <ul>
            {COURSES.flatMap((c) => list.filter((p) => p.course === c.key).map((p) => {
              const state = stateOf(p, data.rules[c.key]);
              return (
                <li key={p.id}>
                  <b>{c.title}{p.subType && ` (${p.subType})`}</b>
                  <span>Gần nhất {formatDate(p.last)}, tiếp theo {formatDate(nextDate(p.last, data.rules[c.key].months))}</span>
                  <span className={`badge ${STATE_BADGE[state]}`}>{STATE_TEXT[state]}</span>
                  {isFuture(p.last) && <span className="badge badge-red">Ngày ở tương lai</span>}
                </li>
              );
            }))}
          </ul>
        </article>
      ))}
    </>
  );
}

type Dialog = { kind: "add" | "rule" } | { kind: "edit" | "delete"; person: Person } | null;

interface CourseTabProps {
  course: Course;
  people: Person[];
  rule: Rule;
  names: UnitNames;
  pageUnits: string[];
  user: Profile;
  setPeople: (update: (old: Person[]) => Person[]) => void;
  setRule: (rule: Rule) => void;
}

function CourseTab({ course, people, rule, names, pageUnits, user, setPeople, setRule }: CourseTabProps) {
  const [state, setState] = useState<State | "">("");
  const [unit, setUnit] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null); // khác null: đang chọn nhiều người
  const [notice, setNotice] = useState("");
  const close = useCallback(() => setDialog(null), []);
  const editable = canEdit(user, TRAINING_PAGE);

  const units = [...pageUnits];
  for (const p of people) if (!units.some((u) => names.key(u) === names.key(p.unit))) units.push(names.label(p.unit));
  const shown = people.filter((p) => (!state || stateOf(p, rule) === state) && (!unit || names.key(p.unit) === names.key(unit)));

  const repeated = (pick: (p: Person) => string) => {
    const count = new Map<string, number>();
    for (const p of people) count.set(pick(p), (count.get(pick(p)) ?? 0) + 1);
    return new Set([...count].filter(([k, n]) => k && n > 1).map(([k]) => k));
  };
  const samePid = repeated((p) => fold(p.pid));
  const sameName = repeated((p) => fold(p.name));
  const future = people.filter((p) => isFuture(p.last)).length;

  const open = (d: Dialog) => {
    setNotice("");
    setDialog(d);
  };
  const report = (action: "create" | "update" | "delete", detail: string, id: string) => {
    void logActivity(user, { action, module: "Huấn luyện - Đào tạo", detail: `đã ${detail}`, ref_table: "hl_nhansu", ref_id: id });
    setNotice(`Đã ${detail}.`);
  };
  const toggle = (id: string) => setPicked((old) => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const allPicked = !!picked && shown.length > 0 && shown.every((p) => picked.has(p.id));

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox></div>
      <p className="muted">
        {course.description}. Huấn luyện lại sau <b>{rule.months} tháng</b>, báo trước khi hết hạn <b>{rule.warnDays} ngày</b>.{" "}
        {editable && <button className={styles.link} onClick={() => open({ kind: "rule" })}>Đổi thời hạn</button>}
      </p>
      <div className={styles.tiles}>
        <button className="card" aria-pressed={!state} onClick={() => setState("")}><b>{people.length}</b> Tổng số người</button>
        {(["ok", "soon", "late"] as const).map((s) => (
          <button key={s} className={`card ${styles[s]}`} aria-pressed={state === s} onClick={() => setState(state === s ? "" : s)}>
            <b>{people.filter((p) => stateOf(p, rule) === s).length}</b> {STATE_TEXT[s]}
          </button>
        ))}
      </div>
      {future > 0 && (
        <p className={styles.warning}>
          Có <b>{future} người</b> có ngày huấn luyện gần nhất ở tương lai, có thể đã nhập nhầm ngày hết hạn. Trạng thái của những người này chưa đáng tin.
        </p>
      )}
      {(samePid.size > 0 || sameName.size > 0) && (
        <p className={styles.warning}>
          Trùng trong khoá này: {[samePid.size && `${samePid.size} danh số`, sameName.size && `${sameName.size} họ tên`].filter(Boolean).join(", ")}. Các dòng trùng có ghi chú trong bảng.
        </p>
      )}

      <div className="toolbar">
        <select className={`inp ${table.filter}`} aria-label="Đơn vị" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">Tất cả đơn vị</option>
          {units.map((u) => <option key={u}>{u}</option>)}
        </select>
        <select className="inp" aria-label="Trạng thái" value={state} onChange={(e) => setState(e.target.value as State | "")}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(STATE_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="muted">{shown.length} người</span>
        <div className="spacer" />
        {editable && !picked && (
          <>
            <button className="btn btn-ghost" onClick={() => { setNotice(""); setPicked(new Set()); }}><UsersRound size={16} /> Cập nhật nhiều người</button>
            <button className="btn btn-accent" onClick={() => open({ kind: "add" })}><Plus size={16} /> Thêm người</button>
          </>
        )}
      </div>
      {picked && (
        <BatchBar
          ids={[...picked]} onCancel={() => setPicked(null)}
          onSaved={(ids, last) => {
            setPeople((old) => old.map((p) => (ids.includes(p.id) ? { ...p, last } : p)));
            setPicked(null);
            report("update", `cập nhật ngày huấn luyện ${course.title} là ${formatDate(last)} cho ${ids.length} người`, course.key);
          }}
        />
      )}

      <div className={`table-wrap ${table.list}`}>
        <table>
          <thead>
            <tr>
              {picked && (
                <th>
                  <input
                    type="checkbox" aria-label="Chọn tất cả người đang hiện" checked={allPicked}
                    onChange={() => setPicked(new Set(allPicked ? [...picked].filter((id) => !shown.some((p) => p.id === id)) : [...picked, ...shown.map((p) => p.id)]))}
                  />
                </th>
              )}
              <th>STT</th><th>Họ và tên</th><th>Danh số</th><th>Chức danh</th><th>Đơn vị</th>{course.subTypes && <th>Loại</th>}
              <th>Gần nhất</th><th>Tiếp theo</th><th>Trạng thái</th>{editable && !picked && <th />}
            </tr>
          </thead>
          <tbody>
            {!shown.length && <tr><td colSpan={11} className={table.empty}>{people.length ? "Không có ai khớp bộ lọc." : "Khoá này chưa có ai."}</td></tr>}
            {shown.map((p, i) => {
              const s = stateOf(p, rule);
              return (
                <tr key={p.id}>
                  {picked && <td><input type="checkbox" aria-label={`Chọn ${p.name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} /></td>}
                  <td data-label="STT">{i + 1}</td>
                  <td className={table.name}>
                    {p.name}
                    {sameName.has(fold(p.name)) && <span className={styles.flag}>Trùng họ tên</span>}
                    {p.note && <span className={table.sub}>{p.note}</span>}
                  </td>
                  <td data-label="Danh số">{p.pid}{samePid.has(fold(p.pid)) && <span className={styles.flag}>Trùng danh số</span>}</td>
                  <td data-label="Chức danh" className={table.wrap}>{p.title || "—"}</td>
                  <td data-label="Đơn vị" className={table.wrap}>{names.label(p.unit)}</td>
                  {course.subTypes && <td data-label="Loại">{p.subType || "—"}</td>}
                  <td data-label="Gần nhất">{formatDate(p.last)}{isFuture(p.last) && <span className={styles.flag}>Ngày ở tương lai</span>}</td>
                  <td data-label="Tiếp theo">{formatDate(nextDate(p.last, rule.months))}</td>
                  <td data-label="Trạng thái"><span className={`badge ${STATE_BADGE[s]}`}>{STATE_TEXT[s]}</span></td>
                  {editable && !picked && (
                    <td className={table.actions}>
                      <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "edit", person: p })}>Sửa</button>
                      <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "delete", person: p })}>Xoá</button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editable && (dialog?.kind === "add" || dialog?.kind === "edit") && (
        <PersonModal
          course={course} people={people} units={units} names={names} person={dialog.kind === "edit" ? dialog.person : undefined} defaultUnit={unit}
          onClose={close}
          onSaved={(saved, isNew, again) => {
            setPeople((old) => [...old.filter((p) => !saved.some((s) => s.id === p.id)), ...saved]);
            report(isNew ? "create" : "update", `${isNew ? "thêm" : "sửa"} ${saved[0].name} (danh số ${saved[0].pid}), khoá ${course.title}`, saved[0].id);
            if (!again) close();
          }}
        />
      )}
      {editable && dialog?.kind === "rule" && (
        <RuleModal
          course={course} rule={rule} onClose={close}
          onSaved={(r) => { setRule(r); close(); report("update", `đổi thời hạn ${course.title}: ${r.months} tháng, báo trước ${r.warnDays} ngày`, course.key); }}
        />
      )}
      {editable && dialog?.kind === "delete" && (
        <DeleteModal
          title="Xoá người khỏi khoá" table={PEOPLE_TABLE} id={dialog.person.id} onClose={close}
          onDeleted={() => {
            const p = dialog.person;
            setPeople((old) => old.filter((x) => x.id !== p.id));
            close();
            report("delete", `xoá ${p.name} (danh số ${p.pid}) khỏi khoá ${course.title}`, p.id);
          }}
        >
          Xoá <b>{dialog.person.name}</b> khỏi khoá {course.title}?
        </DeleteModal>
      )}
    </>
  );
}
