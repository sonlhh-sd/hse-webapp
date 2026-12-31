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

/** So mã không phân biệt hoa thường và khoảng trắng. */
export const normCode = (s: string | null) => (s ?? "").replace(/\s+/g, "").toUpperCase();
