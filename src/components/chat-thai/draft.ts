/** Bản nháp số liệu đang nhập dở, giữ trong máy để lỡ đóng trang không phải gõ lại. */
import type { FieldKey } from "./waste";

const KEY = "hse_chat_thai_nhap";
const MAX_AGE = 7 * 86_400_000;

export interface Draft {
  year: number;
  month: number;
  values: Record<FieldKey, string>;
  savedAt: number;
}

export function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as Draft | null;
    return d?.values && Date.now() - d.savedAt < MAX_AGE ? d : null;
  } catch {
    return null;
  }
}

export function writeDraft(d: Omit<Draft, "savedAt">): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // Máy hết chỗ lưu: vẫn nhập bình thường, chỉ không có bản nháp
  }
}

export function clearDraft(): void {
  localStorage.removeItem(KEY);
}
