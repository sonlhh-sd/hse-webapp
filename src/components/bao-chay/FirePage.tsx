"use client";

import { Bell, Check, ChevronLeft, ChevronRight, FileText, Lock, LockOpen, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDate } from "@/lib/format";
import { canEdit, type Profile } from "@/lib/profile";
import { errorMessage, ROW_GONE, supabase, unwrap } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";
import { useAuth } from "../AuthProvider";
import { Bars } from "../Bars";
import table from "../dataTable.module.css";
import { DeleteModal } from "../DeleteModal";
import { LoadState } from "../LoadState";
import { ErrorBox, Modal, OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";
import { DeviceModal } from "./DeviceModal";
import { FaultModal } from "./FaultModal";
import {
  byDate, CONFIRM_TABLE, confirmId, DEVICE_TABLE, FAULT_TABLE, faultText, FIRE_PAGE, isOwner, LOCK_TABLE, lockId, toConfirm, toDevice, toFault,
  type Confirm, type Device, type Fault,
} from "./fire";
import styles from "./FirePage.module.css";
import { ReportModal } from "./ReportModal";

interface Data {
  devices: Device[];
  faults: Fault[];
  locks: string[];
  confirms: Confirm[];
}

async function loadData(): Promise<Data> {
  const [devices, faults, locks, confirms] = await Promise.all(
    [DEVICE_TABLE, FAULT_TABLE, LOCK_TABLE, CONFIRM_TABLE].map((t) => supabase.from(t).select("*")),
  );
  return {
    devices: unwrap(devices).map(toDevice).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    faults: unwrap(faults).map(toFault),
    locks: unwrap(locks).map((l) => lockId(Number(l.month), Number(l.year))),
    confirms: unwrap(confirms).map(toConfirm),
  };
}

export function FirePage() {
  const { data, setData, error, reload } = useLoad(loadData);
  return (
    <Shell>
      <PageTitle icon={Bell} title="Báo cáo hệ thống báo cháy tự động">Nhật ký báo lỗi của các hệ thống báo cháy tự động theo từng tháng.</PageTitle>
      {data ? (
        <Content data={data} update={(patch) => setData((old) => old && { ...old, ...patch(old) })} />
      ) : (
        <LoadState error={error} retry={() => void reload()} />
      )}
    </Shell>
  );
}

type Dialog =
  | { kind: "fault"; device: Device; fault?: Fault }
  | { kind: "deleteFault"; fault: Fault }
  | { kind: "device"; device?: Device }
  | { kind: "deleteDevice"; device: Device }
  | { kind: "lock" | "report" }
  | null;

function Content({ data, update }: { data: Data; update: (patch: (old: Data) => Partial<Data>) => void }) {
  const { user } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const close = useCallback(() => setDialog(null), []);

  const { devices, faults, locks, confirms } = data;
  const admin = user?.role === "admin";
  const locked = locks.includes(lockId(month, year));
  const editable = canEdit(user, FIRE_PAGE) && !locked;
  const inMonth = faults.filter((f) => f.month === month && f.year === year).sort(byDate);
  const confirmOf = (d: Device) => confirms.find((c) => c.deviceId === d.id && c.month === month && c.year === year);
  const pending = devices.filter((d) => !inMonth.some((f) => f.deviceId === d.id) && !confirmOf(d));
  // Lỗi của hệ thống đã bị xoá khỏi danh sách vẫn phải thấy được
  const orphans = inMonth.filter((f) => !devices.some((d) => d.id === f.deviceId));
  const years = [...new Set([...faults.map((f) => f.year), now.getFullYear(), year])].sort((a, b) => b - a);
  const author = user ? user.fullname || user.username : "";
  const period = `tháng ${month}/${year}`;

  const goTo = (m: number, y: number) => {
    setMonth(m);
    setYear(y);
    setNotice("");
    setError("");
  };
  const shift = (step: 1 | -1) => {
    const i = year * 12 + month - 1 + step;
    goTo((i % 12) + 1, Math.floor(i / 12));
  };
  const open = (d: Dialog) => {
    setNotice("");
    setError("");
    setDialog(d);
  };
  const report = (action: ActivityEntry["action"], detail: string, ref_table: string, ref_id: string) => {
    if (user) void logActivity(user, { action, module: "Báo cháy tự động", detail: `đã ${detail}`, ref_table, ref_id });
    setNotice(`Đã ${detail}.`);
    close();
  };
  const run = async (key: string, failed: string, action: () => Promise<void>) => {
    setNotice("");
    setError("");
    setBusy(key);
    try {
      await action();
    } catch (e) {
      setError(`${failed}: ${errorMessage(e)}`);
    } finally {
      setBusy("");
    }
  };

  const confirmClean = (d: Device) => run(d.id, "Chưa xác nhận được", async () => {
    const row = { id: confirmId(d.id, month, year), deviceId: d.id, month, year, createdBy: author, createdAt: new Date().toISOString() };
    const saved = unwrap(await supabase.from(CONFIRM_TABLE).upsert(row).select());
    if (!saved.length) throw new Error(ROW_GONE);
    update((old) => ({ confirms: [...old.confirms.filter((c) => c.id !== row.id), row] }));
    report("create", `xác nhận ${d.name} (${d.location}) không có lỗi ${period}`, "pccc_confirms", row.id);
  });
  const undoConfirm = (d: Device, c: Confirm) => run(d.id, "Chưa huỷ được", async () => {
    unwrap(await supabase.from(CONFIRM_TABLE).delete().eq("id", c.id));
    update((old) => ({ confirms: old.confirms.filter((x) => x.id !== c.id) }));
    report("delete", `huỷ xác nhận không có lỗi của ${d.name} (${d.location}) ${period}`, "pccc_confirms", c.id);
  });
  const toggleLock = () => run("lock", locked ? "Chưa mở khoá được" : "Chưa khoá được", async () => {
    const id = lockId(month, year);
    if (locked) {
      const gone = unwrap(await supabase.from(LOCK_TABLE).delete().eq("id", id).select("id"));
      if (!gone.length) throw new Error(ROW_GONE);
      update((old) => ({ locks: old.locks.filter((l) => l !== id) }));
    } else {
      const saved = unwrap(await supabase.from(LOCK_TABLE)
        .upsert({ id, month: String(month), year: String(year), lockedBy: author, lockedAt: new Date().toISOString() }).select());
      if (!saved.length) throw new Error(ROW_GONE);
      update((old) => ({ locks: [...old.locks, id] }));
    }
    report("update", `${locked ? "mở khoá" : "khoá"} sổ ${period}`, "pccc_errors", id);
  });

  return (
    <>
      <div className={styles.notice}><OkBox>{notice}</OkBox><ErrorBox>{error}</ErrorBox></div>
      <div className={`card ${styles.bar}`}>
        <div className={styles.month}>
          <button className="btn btn-ghost btn-sm" aria-label="Tháng trước" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
          <select className="inp" aria-label="Tháng" value={month} onChange={(e) => goTo(Number(e.target.value), year)}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Tháng {i + 1}</option>)}
          </select>
          <select className="inp" aria-label="Năm" value={year} onChange={(e) => goTo(month, Number(e.target.value))}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" aria-label="Tháng sau" onClick={() => shift(1)}><ChevronRight size={16} /></button>
        </div>
        <p>
          <b>{inMonth.length}</b> lỗi, <b>{new Set(inMonth.map((f) => f.deviceId)).size}/{devices.length}</b> hệ thống có lỗi{" "}
          <span className={`badge ${pending.length ? "badge-orange" : "badge-green"}`}>
            {pending.length ? `Còn ${pending.length} hệ thống chưa xác nhận` : "Đã đủ các hệ thống"}
          </span>{" "}
          <span className={`badge ${locked ? "badge-gray" : "badge-orange"}`}>{locked ? "Đã khoá sổ" : "Chưa khoá sổ"}</span>
        </p>
        {admin && (
          <div className={table.actions}>
            <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "report" })}><FileText size={15} /> Tạo báo cáo</button>
            <button className="btn btn-ghost btn-sm" disabled={busy === "lock"} onClick={() => open({ kind: "lock" })}>
              {locked ? <><LockOpen size={15} /> Mở khoá sổ</> : <><Lock size={15} /> Khoá sổ</>}
            </button>
          </div>
        )}
      </div>

      {!devices.length && <div className={table.empty}>Chưa có hệ thống nào. Admin cần thêm hệ thống trước.</div>}
      {devices.map((d) => {
        const list = inMonth.filter((f) => f.deviceId === d.id);
        const ok = confirmOf(d);
        return (
          <section key={d.id} className={styles.system}>
            <header>
              <h2>{d.name}<small>{d.location}</small></h2>
              {list.length ? (
                <span className="badge badge-red">{list.length} lỗi</span>
              ) : ok ? (
                <span className={styles.clean}>
                  <Check size={15} /> Không có lỗi <small>{ok.createdBy}, {formatDate(ok.createdAt)}</small>
                  {editable && isOwner(user, ok) && <button className="btn btn-ghost btn-sm" disabled={busy === d.id} onClick={() => void undoConfirm(d, ok)}>Huỷ xác nhận</button>}
                </span>
              ) : (
                <span className="badge badge-orange">Chưa xác nhận</span>
              )}
              <div className="spacer" />
              {editable && !list.length && !ok && (
                <button className="btn btn-ghost btn-sm" disabled={busy === d.id} onClick={() => void confirmClean(d)}><Check size={15} /> Xác nhận không có lỗi</button>
              )}
              {editable && <button className="btn btn-sm" onClick={() => open({ kind: "fault", device: d })}><Plus size={15} /> Nhập báo lỗi</button>}
            </header>
            {list.length > 0 && (
              <FaultTable faults={list} user={user} editable={editable} onEdit={(fault) => open({ kind: "fault", device: d, fault })} onDelete={(fault) => open({ kind: "deleteFault", fault })} />
            )}
          </section>
        );
      })}
      {orphans.length > 0 && (
        <section className={styles.system}>
          <header><h2>Hệ thống đã xoá khỏi danh sách</h2><span className="badge badge-red">{orphans.length} lỗi</span></header>
          <FaultTable faults={orphans} user={user} editable={editable} onDelete={(fault) => open({ kind: "deleteFault", fault })} />
        </section>
      )}

      <YearStats data={data} year={year} month={month} onPick={(m) => goTo(m, year)} />

      {admin && (
        <>
          <div className="toolbar" style={{ marginTop: 24 }}>
            <h2 className={styles.h}>Danh sách hệ thống báo cháy</h2>
            <div className="spacer" />
            <button className="btn btn-ghost" onClick={() => open({ kind: "device" })}><Plus size={16} /> Thêm hệ thống</button>
          </div>
          <div className={`table-wrap ${table.list}`}>
            <table>
              <thead><tr><th>Tên hệ thống</th><th>Vị trí lắp đặt</th><th /></tr></thead>
              <tbody>
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td className={table.name}>{d.name}</td>
                    <td data-label="Vị trí" className={table.wrap}>{d.location}</td>
                    <td className={table.actions}>
                      <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: "device", device: d })}>Sửa</button>
                      <button className="btn btn-danger btn-sm" onClick={() => open({ kind: "deleteDevice", device: d })}>Xoá</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editable && dialog?.kind === "fault" && (
        <FaultModal
          device={dialog.device} fault={dialog.fault} month={month} year={year} history={faults.filter((f) => f.deviceId === dialog.device.id)}
          confirm={confirmOf(dialog.device)} author={author} onClose={close}
          onSaved={(f, isNew) => {
            const cleared = isNew ? confirmId(f.deviceId, month, year) : "";
            update((old) => ({ faults: [...old.faults.filter((x) => x.id !== f.id), f], confirms: old.confirms.filter((c) => c.id !== cleared) }));
            report(isNew ? "create" : "update", `${isNew ? "nhập" : "sửa"} lỗi ${period}, ${dialog.device.name}: ${faultText(f)}`, "pccc_errors", f.id);
          }}
        />
      )}
      {editable && dialog?.kind === "deleteFault" && (
        <DeleteModal
          title="Xoá báo lỗi" table={FAULT_TABLE} id={dialog.fault.id} onClose={close}
          onDeleted={() => {
            update((old) => ({ faults: old.faults.filter((f) => f.id !== dialog.fault.id) }));
            report("delete", `xoá lỗi ${period}: ${faultText(dialog.fault)}`, "pccc_errors", dialog.fault.id);
          }}
        >
          Xoá <b>{faultText(dialog.fault)}</b>, phát hiện ngày {formatDate(dialog.fault.date)}?
        </DeleteModal>
      )}
      {admin && dialog?.kind === "device" && (
        <DeviceModal
          device={dialog.device} author={author} onClose={close}
          onSaved={(d, isNew) => {
            update((old) => ({ devices: isNew ? [...old.devices, d] : old.devices.map((x) => (x.id === d.id ? d : x)) }));
            report(isNew ? "create" : "update", `${isNew ? "thêm" : "sửa"} hệ thống ${d.name} (${d.location})`, "pccc_devices", d.id);
          }}
        />
      )}
      {admin && dialog?.kind === "deleteDevice" && (
        <DeleteModal
          title="Xoá hệ thống" table={DEVICE_TABLE} id={dialog.device.id} onClose={close}
          onDeleted={() => {
            update((old) => ({ devices: old.devices.filter((d) => d.id !== dialog.device.id) }));
            report("delete", `xoá hệ thống ${dialog.device.name} (${dialog.device.location})`, "pccc_devices", dialog.device.id);
          }}
        >
          Xoá hệ thống <b>{dialog.device.name}</b> ({dialog.device.location})? {faults.filter((f) => f.deviceId === dialog.device.id).length} báo lỗi đã nhập vẫn được giữ lại.
        </DeleteModal>
      )}
      {admin && dialog?.kind === "lock" && (
        <Modal
          title={`${locked ? "Mở khoá" : "Khoá"} sổ ${period}`} onClose={close} onSubmit={() => void toggleLock()}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={close}>Huỷ</button>
              <button className="btn btn-accent" disabled={busy === "lock"}>{locked ? "Mở khoá sổ" : "Khoá sổ"}</button>
            </>
          }
        >
          {!locked && pending.length > 0 && (
            <div className={styles.warning}>
              Còn {pending.length} hệ thống chưa có báo lỗi và chưa ai xác nhận không có lỗi:
              <ul>{pending.map((d) => <li key={d.id}>{d.name}, {d.location}</li>)}</ul>
            </div>
          )}
          <p>{locked ? "Mọi người có quyền sẽ sửa được số liệu tháng này." : "Sau khi khoá, không ai thêm, sửa, xoá được số liệu tháng này cho tới khi Admin mở lại."}</p>
          <ErrorBox>{error}</ErrorBox>
        </Modal>
      )}
      {admin && dialog?.kind === "report" && (
        <ReportModal month={month} year={year} devices={devices} faults={inMonth} pending={pending} author={author} onClose={close} />
      )}
    </>
  );
}

interface FaultTableProps {
  faults: Fault[];
  user: Profile | null;
  editable: boolean;
  onEdit?: (fault: Fault) => void;
  onDelete: (fault: Fault) => void;
}

function FaultTable({ faults, user, editable, onEdit, onDelete }: FaultTableProps) {
  return (
    <div className={`table-wrap ${table.list}`}>
      <table>
        <thead><tr><th>Tình trạng</th><th>Phát hiện</th><th>Biện pháp khắc phục</th><th>Người nhập</th>{editable && <th />}</tr></thead>
        <tbody>
          {faults.map((f) => (
            <tr key={f.id}>
              <td className={table.name}>
                {faultText(f)}
                {f.custom && (f.part || f.place) && <span className={table.sub}>{[f.part, f.place].filter(Boolean).join(" - ")}</span>}
              </td>
              <td data-label="Phát hiện">{formatDate(f.date)}</td>
              <td data-label="Biện pháp" className={table.wrap}>{f.measure || "—"}</td>
              <td data-label="Người nhập">{f.createdBy || "—"}</td>
              {editable && (
                <td className={table.actions}>
                  {isOwner(user, f) && (
                    <>
                      {onEdit && <button className="btn btn-ghost btn-sm" onClick={() => onEdit(f)}>Sửa</button>}
                      <button className="btn btn-danger btn-sm" onClick={() => onDelete(f)}>Xoá</button>
                    </>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function YearStats({ data, year, month, onPick }: { data: Data; year: number; month: number; onPick: (month: number) => void }) {
  const months = Array.from({ length: 12 }, (_, i) => ({
    m: i + 1, locked: data.locks.includes(lockId(i + 1, year)), n: data.faults.filter((f) => f.year === year && f.month === i + 1).length,
  }));
  const max = Math.max(1, ...months.map((x) => x.n));
  const closed = data.faults.filter((f) => f.year === year && data.locks.includes(lockId(f.month, year)));

  return (
    <>
      <h2 className={styles.h} style={{ margin: "26px 0 10px" }}>Thống kê năm {year}</h2>
      <div className={styles.stats}>
        <div className={`card ${styles.chart}`}>
          <b>Số lỗi theo tháng</b>
          <div>
            {months.map((x) => (
              <button
                key={x.m} aria-pressed={x.m === month} onClick={() => onPick(x.m)}
                title={`Tháng ${x.m}/${year}: ${x.n} lỗi${x.locked ? "" : ", chưa khoá sổ"}`}
              >
                <span>{x.locked || x.n ? x.n : "–"}</span>
                <i className={x.locked ? undefined : styles.open} style={{ height: `${(x.n / max) * 120 + 3}px` }} />
                T{x.m}
              </button>
            ))}
          </div>
          <p><i /> Đã khoá sổ <i className={styles.open} /> Chưa khoá, số liệu còn thay đổi</p>
        </div>
        {closed.length > 0 && (
          <Bars
            title="Lỗi theo hệ thống, tính các tháng đã khoá sổ" percent
            items={data.devices.map((d): [string, number] => [`${d.name}, ${d.location}`, closed.filter((f) => f.deviceId === d.id).length]).sort((a, b) => b[1] - a[1])}
          />
        )}
      </div>
    </>
  );
}
