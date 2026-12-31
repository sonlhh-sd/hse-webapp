import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
// Dùng chung file CSS với các trang cũ; hse-theme.css phải nạp sau cùng.
import "../../public/assets/style.css";
import "../../public/assets/header-auth.css";
import "../../public/assets/hse-theme.css";

export const metadata: Metadata = {
  title: { default: "Quản lý HSE · Vietsovpetro", template: "%s · Quản lý HSE" },
  description: "Liên doanh Việt - Nga Vietsovpetro · Xí nghiệp Dịch vụ Cảng và CƯVTTB",
  icons: { icon: "/assets/vsp-favicon.png", apple: "/assets/apple-touch-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
