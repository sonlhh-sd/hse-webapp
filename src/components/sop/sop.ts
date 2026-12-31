export const SOP_TABLE = "SOP";

export interface Sop {
  id: string;
  ma_td: string | null;
  ten_sop: string | null;
  don_vi: string | null;
  ngay_pd: string | null;
  link: string | null;
  createdAt: string | null;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Chỉ nhận http/https, chặn các dạng như "javascript:". */
export function isWebLink(s: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}

/** So mã không phân biệt hoa thường và khoảng trắng. */
export const normCode = (s: string | null) => (s ?? "").replace(/\s+/g, "").toUpperCase();
