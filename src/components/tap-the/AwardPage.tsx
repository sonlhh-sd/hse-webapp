"use client";

import { FileSpreadsheet, Trophy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { logActivity } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { ADMIN_HREF } from "@/lib/menu";
import { canEdit } from "@/lib/profile";
import { errorMessage, supabase, unwrap } from "@/lib/supabase";
import { fetchUnits, unitNames, unitsOfPage, type UnitRow } from "@/lib/units";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import table from "../dataTable.module.css";
import { LoadState } from "../LoadState";
import { ErrorBox, OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import {
  AWARD_TABLE, CELL_TEXT, cellState, currentQuarter, quarterId, quarterLabel, quarterRange, roman, toAward,
  type Accident, type Award, type CellState,
} from "./award";
import { AwardModal } from "./AwardModal";
import styles from "./AwardPage.module.css";

const SLUG = "tap-the-xuat-sac";
const MARK: Record<CellState, string> = { yes: "✓", no: "", accident: "×", pending: "" };

interface Data {
  awards: Award[];
  units: UnitRow[];
  accidents: Accident[];
}

export function AwardPage() {
  const { user } = useAuth();
  const signedIn = !!user;
  const load = useCallback(async (): Promise<Data> => {
    const [awards, units, accidents] = await Promise.all([
      supabase.from(AWARD_TABLE).select("*"),
      fetchUnits(),
      supabase.from("TaiNan-SuCo_SuKien").select(signedIn ? "id,loai,thoiGian,ten" : "id,loai,thoiGian"),
    ]);
    return { awards: unwrap(awards).map(toAward), units, accidents: unwrap(accidents) as unknown as Accident[] };
  }, [signedIn]);
  const { data, setData, error, reload } = useLoad(load);

  return (
    <Shell>
      <PageTitle icon={Trophy} title="Tập thể xuất sắc ATSKMT">
        Các đơn vị được công nhận xuất sắc về An toàn - Sức khoẻ - Môi trường theo quý.
      </PageTitle>
      {!data ? (
        <LoadState error={error} retry={() => void reload()} />
      ) : (
        <Content data={data} setAwards={(update) => setData((old) => old && { ...old, awards: update(old.awards) })} />
      )}
    </Shell>
  );
}

function Content({ data, setAwards }: { data: Data; setAwards: (update: (old: Award[]) => Award[]) => void }) {
  const { user } = useAuth();
  const [period, setPeriod] = useState("all");
  const [editing, setEditing] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setEditing(null), []);

  // Màn hẹp: cuộn bảng về các quý gần nhất
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [period]);

  const { awards, accidents } = data;
  const names = unitNames(data.units);
  const editable = canEdit(user, SLUG);
  const byId = new Map(awards.map((a) => [a.id, a]));
  const all = quarterRange(awards);
  const years = [...new Set(all.map((i) => Math.floor(i / 4)))].reverse();
  const thisYear = new Date().getFullYear();
  const quarters = all.filter((i) => {
    const y = Math.floor(i / 4);
    return period === "all" || (period === "3y" ? y > thisYear - 3 : y === Number(period));
  });

  // Đơn vị đang xét, cộng các đơn vị cũ còn trong dữ liệu
  const active = unitsOfPage(data.units, SLUG);
  const units = new Map(active.map((u) => [names.key(u), u]));
  for (const a of awards) for (const u of a.donVi) if (!units.has(names.key(u))) units.set(names.key(u), names.label(u));

  const count = (key: string) => quarters.filter((i) => cellState(byId.get(quarterId(i)), key, names) === "yes").length;
  const best = Math.max(0, ...[...units.keys()].map(count));
  const latest = [...awards].filter((a) => a.trangThai === "xet").sort((a, b) => b.nam - a.nam || b.quy - a.quy)[0];
  const skipped = awards.filter((a) => a.trangThai === "tnld").sort((a, b) => b.nam - a.nam || b.quy - a.quy);
  const lastFinished = currentQuarter() - 1;
  const indexOf = (a: Award) => a.nam * 4 + a.quy - 1;

  const open = (i: number) => {
    setNotice("");
    setEditing(i);
  };
  const report = (action: "create" | "update" | "delete", detail: string, id: string) => {
    if (user) void logActivity(user, { action, module: "Tập thể xuất sắc ATSKMT", detail: `đã ${detail}`, ref_table: "tap_the_xuat_sac", ref_id: id });
    setNotice(`Đã ${detail}.`);
    close();
  };

  const exportExcel = async () => {
    setError("");
    try {
      const { downloadExcel, num, text } = await import("@/lib/excel");
      await downloadExcel(`TapTheXuatSac_${period === "all" ? "TatCa" : period === "3y" ? "3Nam" : period}`, [{
        name: "Tập thể xuất sắc",
        title: "TẬP THỂ XUẤT SẮC VỀ AN TOÀN - SỨC KHOẺ - MÔI TRƯỜNG",
        header: ["Quý", ...units.values()],
        widths: [11, ...[...units.values()].map((u) => Math.max(13, u.length + 2))],
        rows: [
          ...quarters.map((i) => {
            const award = byId.get(quarterId(i));
            return award?.trangThai === "tnld"
              ? [text(quarterLabel(i)), text("Không được nhận do TNLĐ")]
              : [text(quarterLabel(i)), ...[...units.keys()].map((key) => (cellState(award, key, names) === "yes" ? num(1) : null))];
          }),
          [text("Tổng", true), ...[...units.keys()].map((key) => num(count(key), true))],
        ],
      }]);
    } catch (e) {
      setError(`Không xuất được Excel: ${errorMessage(e)}`);
    }
  };

  return (
    <>
      <OkBox>{notice}</OkBox>
      <ErrorBox>{error}</ErrorBox>
      <div className="toolbar">
        <select className="inp" aria-label="Giai đoạn" value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="all">Tất cả các năm</option>
          <option value="3y">3 năm gần nhất</option>
          {years.map((y) => <option key={y} value={y}>Năm {y}</option>)}
        </select>
        <button className="btn btn-ghost" onClick={() => void exportExcel()}><FileSpreadsheet size={16} /> Xuất Excel</button>
        <div className="spacer" />
        {editable && <button className="btn btn-accent" onClick={() => open(lastFinished)}>Cập nhật kết quả quý</button>}
      </div>

      {editable && !byId.has(quarterId(lastFinished)) && (
        <p className={styles.note}>
          Quý {quarterLabel(lastFinished)} đã kết thúc nhưng chưa có kết quả.{" "}
          <button className="btn btn-ghost btn-sm" onClick={() => open(lastFinished)}>Cập nhật ngay</button>
        </p>
      )}
      {editable && !active.length && (
        <p className={styles.note}>
          Chưa có đơn vị nào được bật cho trang này. Vào <a href={ADMIN_HREF}>Quản trị hệ thống</a>, mục Danh mục đơn vị, đánh dấu cột Tập thể xuất sắc.
        </p>
      )}

      <div className={`card ${styles.best}`}>
        <Trophy size={26} />
        <div>
          <span>Đơn vị đạt nhiều lần nhất</span>
          <b>{best ? `${[...units].filter(([key]) => count(key) === best).map(([, u]) => u).join(", ")} · ${best} lần` : "Chưa có đơn vị nào được công nhận trong giai đoạn này"}</b>
        </div>
      </div>

      <div className={styles.split}>
        <div className={`card ${styles.map}`} ref={scroller}>
          {!units.size ? <div className={table.empty}>Chưa có đơn vị nào để hiển thị.</div> : (
            <table>
              <thead>
                <tr>
                  <th className={styles.unit}>Đơn vị</th>
                  {quarters.map((i) => (
                    <th key={i} className={i % 4 === 0 ? styles.newYear : undefined}>
                      <small>{i % 4 === 0 || i === quarters[0] ? Math.floor(i / 4) : " "}</small>
                      {editable
                        ? <button title={`Sửa kết quả quý ${quarterLabel(i)}`} onClick={() => open(i)}>{roman(i)}</button>
                        : roman(i)}
                    </th>
                  ))}
                  <th className={styles.newYear}>Tổng</th>
                </tr>
              </thead>
              <tbody>
                {[...units].map(([key, unit]) => (
                  <tr key={key}>
                    <th scope="row" className={styles.unit}>{unit}</th>
                    {quarters.map((i) => {
                      const state = cellState(byId.get(quarterId(i)), key, names);
                      const label = `${quarterLabel(i)} · ${unit}: ${CELL_TEXT[state]}`;
                      return (
                        <td key={i} title={label} aria-label={label} className={`${styles[state]} ${i % 4 === 0 ? styles.newYear : ""}`}>{MARK[state]}</td>
                      );
                    })}
                    <td className={`${styles.newYear} ${styles.total}`}>{count(key)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={styles.legend}>
            <span><i className={styles.yes}>✓</i> Được công nhận</span>
            <span><i className={styles.accident}>×</i> Không xét do TNLĐ</span>
            <span><i className={styles.pending} /> Chưa có kết quả</span>
          </p>
        </div>

        <div className={`card ${styles.side}`}>
          <h3>Quý gần nhất</h3>
          {latest ? (
            <>
              <p>Quý {quarterLabel(indexOf(latest))}: <b>{latest.donVi.map(names.label).join(", ") || "không có đơn vị nào được công nhận"}</b></p>
              {latest.ghiChu && <p className="muted">{latest.ghiChu}</p>}
            </>
          ) : <p className="muted">Chưa có kết quả nào.</p>}
          <h3>Quý không xét do tai nạn lao động</h3>
          {!skipped.length && <p className="muted">Không có.</p>}
          {skipped.map((a) => (
            <div key={a.id} className={styles.skipped}>
              <b>Quý {quarterLabel(indexOf(a))}</b>
              {a.tnldIds.map((id) => {
                const x = accidents.find((v) => v.id === id);
                return (
                  <p key={id}>
                    {x ? `${x.ten ?? "Đăng nhập để xem tên vụ việc"} · ${formatDate(x.thoiGian?.slice(0, 10))}` : "Vụ việc không còn trong trang Tai nạn - Sự cố"}
                  </p>
                );
              })}
              {a.ghiChu && <p className="muted">{a.ghiChu}</p>}
            </div>
          ))}
          {skipped.length > 0 && <a href="/tai-nan-su-co">Xem ở trang Tai nạn - Sự cố</a>}
        </div>
      </div>

      {editable && editing !== null && (
        <AwardModal
          key={editing} quarter={editing} years={years} award={byId.get(quarterId(editing))} accidents={accidents} units={active} names={names}
          author={user ? user.fullname || user.username : ""} onQuarter={setEditing} onClose={close}
          onSaved={(a, isNew) => {
            setAwards((old) => [...old.filter((x) => x.id !== a.id), a]);
            const result = a.trangThai === "tnld" ? "không xét do TNLĐ" : a.donVi.join(", ") || "không có đơn vị được công nhận";
            report(isNew ? "create" : "update", `${isNew ? "nhập" : "cập nhật"} kết quả quý ${quarterLabel(indexOf(a))}: ${result}`, a.id);
          }}
          onDeleted={(a) => {
            setAwards((old) => old.filter((x) => x.id !== a.id));
            report("delete", `xoá kết quả xét quý ${quarterLabel(indexOf(a))}`, a.id);
          }}
        />
      )}
    </>
  );
}
