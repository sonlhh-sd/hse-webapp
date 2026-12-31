/**
 * Số lấy từ cơ sở dữ liệu (cột kiểu chữ): dấu chấm hoặc dấu phẩy đều là thập phân.
 * Trống hoặc không phải số thì null.
 */
export function storedNumber(v: unknown): number | null {
  const s = String(v ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/**
 * Số người dùng gõ theo kiểu Việt Nam: "68.970" là sáu mươi tám nghìn, "12,5" là mười hai rưỡi.
 * "1.5" hoặc "0.125" (không thể là dấu nghìn) vẫn hiểu là thập phân. Không phải số thì null.
 */
export function typedNumber(v: string): number | null {
  let s = v.replace(/\s/g, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replaceAll(".", "");
  return storedNumber(s);
}

/** Hiện lại số trong ô nhập: thập phân bằng dấu phẩy, không có dấu nghìn. */
export const toInput = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export const vn = (n: number, digits = 3) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
