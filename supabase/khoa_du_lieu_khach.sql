-- Khoá dữ liệu cá nhân và nội bộ với khách (người chưa đăng nhập).
-- Chỉ chạy SAU KHI bản web có assets/require-login.js đã lên trang thật.
-- Không đổi hay xoá dữ liệu. Hoàn tác: khoa_du_lieu_khach_hoan_tac.sql

begin;

-- Có tài khoản đang hoạt động (Admin, User hoặc Viewer); tài khoản chờ duyệt thì không
create or replace function public.hse_is_member()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select coalesce((select active from public.profiles where id = auth.uid()), false)
$function$;

-- ── Cấp phát BHLĐ, Huấn luyện, Nhật ký: khách không đọc được gì ─────────
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('CapPhatBHLD_BangSize',       'size_chart_sel'),
      ('CapPhatBHLD_ChoDuyet',       'pending_changes_sel'),
      ('CapPhatBHLD_ChucDanh',       'chuc_danh_sel'),
      ('CapPhatBHLD_DanhMuc',        'danh_muc_sel'),
      ('CapPhatBHLD_DanhSachQuy',    'quy_list_sel'),
      ('CapPhatBHLD_DinhMuc',        'dinh_muc_sel'),
      ('CapPhatBHLD_LichSuNhapXuat', 'lich_su_nhap_xuat_sel'),
      ('CapPhatBHLD_NhanVien',       'nhanvien_sel'),
      ('CapPhatBHLD_NhomNhanVien',   'nhom_nv_sel'),
      ('CapPhatBHLD_NhomTrangBi',    'nhom_tb_sel'),
      ('CapPhatBHLD_PhieuYeuCau',    'phieu_requests_sel'),
      ('CapPhatBHLD_ThongBao',       'notifications_sel'),
      ('CapPhatBHLD_TienTrinh',      'cptt_sel'),
      ('CapPhatBHLD_TonKho',         'ton_kho_sel'),
      ('HuanLuyen-DaoTao_NhanSu',    'hl_nhansu_sel'),
      ('activity_log',               'activity_log_select_all')
    ) as v(bang, quyen)
  loop
    execute format('alter policy %I on public.%I to authenticated using ((select public.hse_is_member()))', t.quyen, t.bang);
    execute format('revoke all on table public.%I from anon', t.bang);
  end loop;
end $$;

revoke all on table public."CapPhatBHLD_Test" from anon;

-- ── Tai nạn - Sự cố: khách chỉ đọc được loại và ngày, đủ để tính số ở trang chủ ──
-- (không đọc được tên vụ việc, mô tả, nạn nhân)
alter policy tnsc_su_kien_sel on public."TaiNan-SuCo_SuKien"
  to authenticated using ((select public.hse_is_member()));
create policy tnsc_su_kien_sel_khach on public."TaiNan-SuCo_SuKien"
  for select to anon using (true);
revoke all on table public."TaiNan-SuCo_SuKien" from anon;
grant select (id, loai, "thoiGian") on table public."TaiNan-SuCo_SuKien" to anon;

commit;
