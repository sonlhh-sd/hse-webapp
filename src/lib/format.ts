import { parseDate } from "./kpi";

const two = (n: number) => String(n).padStart(2, "0");

/** Ngày lưu dạng nào cũng hiện "dd/mm/yyyy"; trống thì "—". */
export function formatDate(v: unknown): string {
  const d = parseDate(v);
  return d ? `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}` : "—";
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Ngày bất kỳ → "yyyy-mm-dd" để lưu; không đọc được thì "". */
export function toIsoDate(v: unknown): string {
  const d = parseDate(v);
  return d ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` : "";
}
