import {
  Bell, BookOpen, CalendarDays, Database, FileText, GraduationCap, HardHat, ListChecks,
  Recycle, ShieldCheck, Stethoscope, TriangleAlert, Trophy, Wrench, type LucideIcon,
} from "lucide-react";

export interface MenuItem {
  slug: string;
  title: string;
  icon: LucideIcon;
  group: "theo-doi" | "ung-dung";
  href: string;
  adminEditOnly?: boolean;
  /** Khách không xem được; dữ liệu bị chặn bằng RLS */
  loginRequired?: boolean;
}

/**
 * Danh mục trang. `href` cho biết trang đang chạy ở đâu:
 *   /slug             đã viết lại bằng React
 *   /slug.html        trang cũ đứng riêng trong public/
 *   /portal.html#slug trang cũ nằm trong khung portal
 * Chuyển xong trang nào thì đổi href của trang đó.
 */
export const MENU: MenuItem[] = [
  { slug: "ke-hoach", title: "Kế hoạch", icon: CalendarDays, group: "theo-doi", href: "/ke-hoach.html" },
  { slug: "tai-nan-su-co", title: "Tai nạn - Sự cố", icon: TriangleAlert, group: "theo-doi", href: "/tai-nan-su-co.html", loginRequired: true },
  { slug: "sop", title: "SOP", icon: FileText, group: "theo-doi", href: "/sop", adminEditOnly: true },
  { slug: "kiem-tra-cac-cap", title: "Kiểm tra các cấp", icon: ListChecks, group: "theo-doi", href: "/kiem-tra-cac-cap.html" },
  { slug: "quan-ly-thiet-bi", title: "Quản lý thiết bị", icon: Wrench, group: "theo-doi", href: "/portal.html#quan-ly-thiet-bi" },
  { slug: "kham-suc-khoe", title: "Khám sức khoẻ nghề nghiệp", icon: Stethoscope, group: "theo-doi", href: "/kham-suc-khoe" },
  { slug: "moi-truong", title: "Xử lý chất thải", icon: Recycle, group: "theo-doi", href: "/moi-truong.html" },
  { slug: "quan-ly-nha-thau", title: "Quản lý nhà thầu", icon: HardHat, group: "theo-doi", href: "/quan-ly-nha-thau" },
  { slug: "tap-the-xuat-sac", title: "Tập thể xuất sắc ATSKMT", icon: Trophy, group: "theo-doi", href: "/portal.html#tap-the-xuat-sac", adminEditOnly: true },
  { slug: "cap-phat-bhld", title: "Cấp phát BHLĐ", icon: ShieldCheck, group: "ung-dung", href: "/cap-phat-bhld.html", loginRequired: true },
  { slug: "huan-luyen-dao-tao", title: "Huấn luyện - Đào tạo", icon: GraduationCap, group: "ung-dung", href: "/portal.html#huan-luyen-dao-tao", loginRequired: true },
  { slug: "bao-chay-tu-dong", title: "Báo cáo hệ thống báo cháy tự động", icon: Bell, group: "ung-dung", href: "/bao-chay-tu-dong.html" },
  { slug: "tra-cuu-atvsld", title: "Tra cứu ATVSLĐ", icon: BookOpen, group: "ung-dung", href: "/portal.html#tra-cuu-atvsld" },
  { slug: "nhap-svodka", title: "Nhập thông tin an toàn trên Svodka", icon: Database, group: "ung-dung", href: "/portal.html#nhap-svodka" },
];

export const ADMIN_HREF = "/portal.html#quan-tri-he-thong";

/** Đích của liên kết cũ dạng "/#slug" (dấu trang đã lưu). */
export function hrefOfSlug(slug: string): string | null {
  if (slug === "quan-tri-he-thong") return ADMIN_HREF;
  return MENU.find((m) => m.slug === slug)?.href ?? null;
}
