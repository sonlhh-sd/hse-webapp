-- Cho khách đọc lại như trước khoa_du_lieu_khach.sql (chỉ quyền ĐỌC).

begin;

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
      ('activity_log',               'activity_log_select_all'),
      ('TaiNan-SuCo_SuKien',         'tnsc_su_kien_sel')
    ) as v(bang, quyen)
  loop
    execute format('alter policy %I on public.%I to anon, authenticated using (true)', t.quyen, t.bang);
    execute format('grant select on table public.%I to anon', t.bang);
  end loop;
end $$;

drop policy if exists tnsc_su_kien_sel_khach on public."TaiNan-SuCo_SuKien";

commit;
