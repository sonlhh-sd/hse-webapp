-- Ẩn đầu mối liên hệ của nhà thầu với khách (người chưa đăng nhập).
-- Chỉ chạy SAU KHI trang /quan-ly-nha-thau mới đã lên trang thật:
-- trang cũ đọc mọi cột nên khách sẽ không tải được danh sách.
-- Không đổi hay xoá dữ liệu.

begin;

-- Khách không còn quyền gì trên bảng, sau đó chỉ được đọc các cột nêu dưới đây
revoke all on table public."NhaThau" from anon;

grant select (id, ten_nha_thau, khu_vuc, hang_muc, hd_bat_dau, hd_ket_thuc, ghi_chu)
  on table public."NhaThau" to anon;

commit;

-- Hoàn tác (khách lại xem được mọi cột):
--   grant select on table public."NhaThau" to anon;
