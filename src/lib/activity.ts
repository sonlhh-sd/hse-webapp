import type { Profile } from "./profile";
import { supabase } from "./supabase";

export interface ActivityEntry {
  action: "create" | "update" | "delete" | "complete";
  module: string;
  detail: string;
  ref_table: string;
  ref_id: string;
}

/** Ghi nhật ký hoạt động. Lỗi ở đây không được làm hỏng thao tác chính đã lưu xong. */
export async function logActivity(user: Profile, entry: ActivityEntry): Promise<void> {
  const { error } = await supabase.from("activity_log").insert({
    user_id: user.id,
    username: user.username,
    fullname: user.fullname,
    avatar_url: user.avatar_url,
    role: user.role,
    ...entry,
  });
  if (error) console.warn("[Nhật ký] Không ghi được:", error.message);
}
