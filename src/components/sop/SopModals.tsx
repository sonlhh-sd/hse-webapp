"use client";

import { useEffect, useState } from "react";
import { logActivity, type ActivityEntry } from "@/lib/activity";
import { formatDateTime, toIsoDate } from "@/lib/format";
import type { Profile } from "@/lib/profile";
import { errorMessage, supabase } from "@/lib/supabase";
import { DateField } from "../DateField";
import { ErrorBox, Field, Modal } from "../Modal";
import { isWebLink, normCode, SOP_TABLE, type Sop } from "./sop";

const GONE = "Tài liệu này không còn trên hệ thống, hoặc tài khoản của bạn không có quyền. Hãy tải lại trang.";

function log(user: Profile, action: ActivityEntry["action"], verb: string, sop: Sop) {
  void logActivity(user, {
    action,
    module: "SOP / Quy trình",
    detail: `${verb} ${sop.ma_td ?? "SOP"} “${sop.ten_sop ?? ""}”`,
    ref_table: "sop",
    ref_id: sop.id,
  });
}

interface EditProps {
  user: Profile;
  sop?: Sop;
  onClose: () => void;
  onSaved: (sop: Sop) => void;
}

export function SopEditModal({ user, sop, onClose, onSaved }: EditProps) {
  const [code, setCode] = useState(sop?.ma_td ?? "");
  const [name, setName] = useState(sop?.ten_sop ?? "");
  const [unit, setUnit] = useState(sop?.don_vi ?? "");
  const [approved, setApproved] = useState(toIsoDate(sop?.ngay_pd));
  const [link, setLink] = useState(sop?.link ?? "");
  const [units, setUnits] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("DonVi")
      .select("ten")
      .eq("active", true)
      .in("nhom", ["don_vi_sx", "phong_ban", "doan_the"])
      .order("sort")
      .then(({ data, error: err }) => {
        if (err) setError(`Không tải được danh mục đơn vị: ${err.message}`);
        else setUnits(data.map((u) => u.ten as string));
      });
  }, []);

  const save = async () => {
    const ma_td = code.trim();
    const ten_sop = name.trim();
    const url = link.trim();
    if (!ma_td || !ten_sop) return setError("Vui lòng nhập Mã tài liệu và Tên SOP.");
    if (url && !isWebLink(url)) return setError("Link tài liệu phải bắt đầu bằng http:// hoặc https://.");
    setError("");
    setBusy(true);
    try {
      // Hỏi lại hệ thống, vì người khác có thể vừa thêm cùng mã
      const all = await supabase.from(SOP_TABLE).select("id,ma_td,ten_sop");
      if (all.error) throw all.error;
      const same = all.data.find((r) => r.id !== sop?.id && normCode(r.ma_td) === normCode(ma_td));
      if (same) throw new Error(`mã ${ma_td} đã dùng cho “${same.ten_sop}”.`);

      const now = new Date().toISOString();
      const author = user.fullname || user.username;
      const values = {
        ma_td, ten_sop, don_vi: unit || null, ngay_pd: approved || null, link: url || null,
        updatedAt: now, updatedBy: author,
      };
      const table = supabase.from(SOP_TABLE);
      const { data, error: err } = await (sop
        ? table.update(values).eq("id", sop.id)
        : table.insert({ ...values, id: crypto.randomUUID(), createdAt: now, createdBy: author })
      ).select();
      if (err) throw err;
      if (!data.length) throw new Error(GONE);
      const saved = data[0] as Sop;
      log(user, sop ? "update" : "create", sop ? "đã cập nhật" : "đã thêm", saved);
      onSaved(saved);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={sop ? "Chỉnh sửa SOP" : "Thêm SOP mới"} width={480} onClose={onClose} onSubmit={() => void save()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-accent" disabled={busy}>{busy ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <Field label="Mã tài liệu *" value={code} onChange={setCode} placeholder="VD: SOP-XSC-01" autoFocus />
      <Field label="Tên SOP *" value={name} onChange={setName} placeholder="Tên đầy đủ của SOP" />
      <div className="field">
        <label>
          Đơn vị thực hiện
          <select className="inp" style={{ marginTop: 6, width: "100%", fontWeight: 400 }} value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">— Chọn đơn vị —</option>
            {/* Tên cũ không còn trong danh mục vẫn giữ được khi sửa mục khác */}
            {unit && !units.includes(unit) && <option>{unit}</option>}
            {units.map((u) => <option key={u}>{u}</option>)}
          </select>
        </label>
      </div>
      <DateField label="Ngày phê duyệt" defaultValue={approved} onChange={setApproved} />
      <Field label="Link tài liệu" value={link} onChange={setLink} placeholder="https://..." />
      {sop?.updatedAt && (
        <p className="muted">
          Sửa lần cuối: {formatDateTime(sop.updatedAt)}{sop.updatedBy && ` · bởi ${sop.updatedBy}`}
        </p>
      )}
    </Modal>
  );
}

interface DeleteProps {
  user: Profile;
  sop: Sop;
  onClose: () => void;
  onDeleted: () => void;
}

export function SopDeleteModal({ user, sop, onClose, onDeleted }: DeleteProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setError("");
    setBusy(true);
    try {
      const { data, error: err } = await supabase.from(SOP_TABLE).delete().eq("id", sop.id).select("id");
      if (err) throw err;
      if (!data.length) throw new Error(GONE);
      log(user, "delete", "đã xoá", sop);
      onDeleted();
    } catch (e) {
      setError(`Chưa xoá được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Xoá tài liệu SOP" width={420} onClose={onClose} onSubmit={() => void remove()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-danger" disabled={busy}>{busy ? "Đang xoá..." : "Xoá"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <p>Xoá <b>{sop.ma_td}</b> – {sop.ten_sop}? Thao tác này không hoàn tác được.</p>
    </Modal>
  );
}
