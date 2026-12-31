"use client";

import { BookOpen, ExternalLink } from "lucide-react";
import { useState } from "react";
import { errorMessage, ROW_GONE, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";
import { isWebLink } from "@/lib/web-link";
import { useAuth } from "../AuthProvider";
import { LoadState } from "../LoadState";
import { ErrorBox, Field, OkBox } from "../Modal";
import { PageTitle } from "../PageTitle";
import { Shell } from "../Shell";

const TABLE = "TraCuuATVSLD";
const KEY = "notebooklm_atvsld";

async function loadLink(): Promise<string> {
  const { data, error } = await supabase.from(TABLE).select("value").eq("key", KEY).maybeSingle();
  if (error) throw error;
  return data?.value ?? "";
}

export function LookupPage() {
  const { user } = useAuth();
  const { data: link, setData: setLink, error, reload } = useLoad(loadLink);
  const ready = link !== null && isWebLink(link);

  return (
    <Shell>
      <PageTitle icon={BookOpen} title="Tra cứu thông tin về ATVSLĐ tại XNDV">
        Tra cứu quy định, quy trình, tài liệu an toàn - vệ sinh lao động qua trợ lý NotebookLM.
      </PageTitle>
      {link === null ? (
        <LoadState error={error} retry={() => void reload()} />
      ) : (
        <>
          <div className="card" style={{ maxWidth: 640, padding: "28px 24px", textAlign: "center" }}>
            <BookOpen size={36} color="var(--accent)" />
            <h3 style={{ margin: "10px 0 6px" }}>Kho tài liệu ATVSLĐ (NotebookLM)</h3>
            <p className="muted" style={{ maxWidth: 440, margin: "0 auto 18px" }}>
              Đặt câu hỏi và tra cứu nhanh. Cần đăng nhập tài khoản Google trên trình duyệt để xem.
            </p>
            {ready ? (
              <a className="btn btn-accent" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Mở tài liệu tra cứu</a>
            ) : (
              <p className="muted">Chưa có liên kết. Quản trị viên cần cấu hình.</p>
            )}
          </div>
          {user?.role === "admin" && <LinkForm link={link} onSaved={setLink} />}
        </>
      )}
    </Shell>
  );
}

function LinkForm({ link, onSaved }: { link: string; onSaved: (link: string) => void }) {
  const [value, setValue] = useState(link);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next = value.trim();
    setNotice("");
    if (next && !isWebLink(next)) return setError("Liên kết phải bắt đầu bằng http:// hoặc https://.");
    setError("");
    setBusy(true);
    try {
      const { data, error: err } = await supabase
        .from(TABLE)
        .upsert({ key: KEY, value: next, updated_at: new Date().toISOString() })
        .select();
      if (err) throw err;
      if (!data.length) throw new Error(ROW_GONE);
      setNotice("Đã lưu liên kết.");
      onSaved(next);
    } catch (e) {
      setError(`Chưa lưu được: ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" style={{ maxWidth: 640, marginTop: 18, padding: "20px 24px" }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <b>Cấu hình liên kết (chỉ Admin)</b>
      <p className="muted" style={{ margin: "4px 0 12px" }}>Dán liên kết chia sẻ NotebookLM, đặt chế độ công khai để mọi người xem được.</p>
      <ErrorBox>{error}</ErrorBox>
      <OkBox>{notice}</OkBox>
      <Field label="Liên kết NotebookLM" value={value} onChange={setValue} placeholder="https://notebooklm.google.com/notebook/..." />
      <button className="btn btn-accent" disabled={busy || value.trim() === link}>{busy ? "Đang lưu..." : "Lưu liên kết"}</button>
    </form>
  );
}
