/* Trang chỉ dành cho người đã đăng nhập: khách được đưa về trang chủ, đăng nhập
   xong tự quay lại đây. Đặt ĐẦU TIÊN trong <head>.
   Đây chỉ là phần giao diện — dữ liệu được chặn thật bằng RLS trên Supabase. */
(function () {
  "use strict";
  if (localStorage.getItem("hse_session") && localStorage.getItem("hse_sb_auth")) return;
  document.documentElement.style.display = "none";
  var page = location.pathname.split("/").pop();
  location.replace("/?login=1&required=1&next=" + encodeURIComponent(page));
})();
