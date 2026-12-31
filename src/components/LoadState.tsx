import table from "./dataTable.module.css";

/** Trạng thái chờ hoặc lỗi khi tải dữ liệu của trang */
export function LoadState({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div className={table.error} role="alert">
      Không tải được dữ liệu: {error}{" "}
      <button className="btn btn-ghost btn-sm" onClick={retry}>Thử lại</button>
    </div>
  ) : (
    <div className={table.empty}>Đang tải…</div>
  );
}
