"use client";

import { useState, type ReactNode } from "react";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { ErrorBox, Modal } from "./Modal";

interface DeleteModalProps {
  title: string;
  table: string;
  id: string;
  /** Câu hỏi xác nhận, nêu rõ tên thứ sắp xoá */
  children: ReactNode;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteModal({ title, table, id, children, onClose, onDeleted }: DeleteModalProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setError("");
    setBusy(true);
    try {
      const { data, error: err } = await supabase.from(table).delete().eq("id", id).select("id");
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      onDeleted();
    } catch (e) {
      setError(`Chưa xoá được: ${errorMessage(e)}`);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title} width={420} onClose={onClose} onSubmit={() => void remove()}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn btn-danger" disabled={busy}>{busy ? "Đang xoá..." : "Xoá"}</button>
        </>
      }
    >
      <ErrorBox>{error}</ErrorBox>
      <p>{children} Thao tác này không hoàn tác được.</p>
    </Modal>
  );
}
