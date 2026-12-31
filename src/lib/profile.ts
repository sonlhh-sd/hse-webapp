import { MENU } from "./menu";
import { supabase } from "./supabase";

export type Role = "admin" | "user" | "viewer";

export interface Profile {
  id: string;
  username: string;
  fullname: string;
  danhSo: string;
  role: Role;
  perms: string[];
  capPhatUnits: string[];
  ktUnits: string[];
  active: boolean;
  pendingApproval: boolean;
  created: string | null;
  avatar_url: string;
}

export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", user: "User", viewer: "Viewer" };
export const ROLE_COLOR: Record<Role, string> = { admin: "#ED3237", user: "#0B7A3E", viewer: "#5F6E82" };

export function toArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string" && v) {
    try {
      const p: unknown = JSON.parse(v);
      return Array.isArray(p) ? p.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    username: data.username ?? "",
    fullname: data.fullname ?? "",
    danhSo: data.danhSo ?? "",
    role: data.role === "admin" || data.role === "user" ? data.role : "viewer",
    perms: toArray(data.perms),
    capPhatUnits: toArray(data.capPhatUnits),
    ktUnits: toArray(data.ktUnits),
    active: data.active !== false,
    pendingApproval: !!data.pendingApproval,
    created: data.created ?? null,
    avatar_url: data.avatar_url ?? "",
  };
}

export function canEdit(u: Profile | null, slug: string): boolean {
  if (!u || !u.active) return false;
  if (u.role === "admin") return true;
  if (u.role === "viewer") return false;
  if (MENU.find((m) => m.slug === slug)?.adminEditOnly) return false;
  return u.perms.includes(slug);
}

export function initials(name: string): string {
  return (name || "?").trim().split(/\s+/).map((w) => w[0] ?? "").slice(-2).join("").toUpperCase();
}
