/** Chỉ nhận http/https, chặn các dạng như "javascript:". */
export function isWebLink(s: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}
