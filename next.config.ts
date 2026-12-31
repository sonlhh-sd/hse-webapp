import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // Giữ các liên kết cũ. Trình duyệt tự mang theo phần #slug qua redirect,
    // trang chủ sẽ đưa tiếp sang đúng trang (xem HomePage).
    return [
      { source: "/index.html", destination: "/", permanent: false },
      { source: "/portal.html", destination: "/", permanent: false },
      { source: "/kham-suc-khoe.html", destination: "/kham-suc-khoe", permanent: false },
      { source: "/moi-truong.html", destination: "/xu-ly-chat-thai", permanent: false },
      { source: "/moi-truong", destination: "/xu-ly-chat-thai", permanent: false },
      { source: "/ke-hoach.html", destination: "/ke-hoach", permanent: false },
      { source: "/kiem-tra-cac-cap.html", destination: "/kiem-tra-cac-cap", permanent: false },
      { source: "/bao-chay-tu-dong.html", destination: "/bao-chay-tu-dong", permanent: false },
      { source: "/tai-nan-su-co.html", destination: "/tai-nan-su-co", permanent: false },
    ];
  },
};

export default nextConfig;
