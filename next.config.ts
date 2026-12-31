import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // Giữ các liên kết cũ. Trình duyệt tự mang theo phần #slug qua redirect,
    // trang chủ sẽ đưa tiếp sang đúng trang (xem HomePage).
    return [
      { source: "/index.html", destination: "/", permanent: false },
      { source: "/kham-suc-khoe.html", destination: "/kham-suc-khoe", permanent: false },
      { source: "/ke-hoach.html", destination: "/ke-hoach", permanent: false },
      { source: "/tai-nan-su-co.html", destination: "/tai-nan-su-co", permanent: false },
    ];
  },
};

export default nextConfig;
