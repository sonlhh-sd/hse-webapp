-- Vá bảo mật mục 1–3. Không đổi hay xoá dữ liệu, không đổi quyền của tài khoản hiện có.
-- Hoàn tác: bao_mat_muc_1_3_hoan_tac.sql

begin;

-- ── Mục 1: hàm cấp quyền Admin ──────────────────────────────────────────
-- Trước: ai cũng gọi được, kể cả chưa đăng nhập.
-- Sau: chỉ chạy được trong Supabase Dashboard (SQL Editor).
revoke execute on function public.bootstrap_admin(text) from public, anon, authenticated;

-- ── Mục 2: đăng ký tài khoản ────────────────────────────────────────────
-- Trước: vai trò, quyền và trạng thái lấy theo những gì người đăng ký tự gửi lên.
-- Sau: tài khoản mới luôn là Viewer, chờ duyệt, không có quyền; chỉ nhận email công ty.
-- Admin tạo tài khoản trong trang Quản trị vẫn như cũ: hàm admin-users tự cập nhật
-- vai trò và quyền ngay sau khi tạo.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if lower(coalesce(new.email, '')) not like '%@vietsov.com.vn' then
    raise exception 'Chỉ nhận email @vietsov.com.vn';
  end if;

  insert into public.profiles
    (id, username, fullname, "danhSo", role, perms, "capPhatUnits", "ktUnits", active, "pendingApproval")
  values
    (new.id, split_part(lower(new.email), '@', 1),
     coalesce(meta->>'fullname', ''), coalesce(meta->>'danhSo', ''),
     'viewer', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, false, true)
  on conflict (id) do nothing;
  return new;
end;
$function$;

-- ── Mục 3a: tự sửa hồ sơ ────────────────────────────────────────────────
-- Trước: người dùng tự đổi được quyền trang, đơn vị phụ trách và tự mở khoá tài khoản.
-- Sau: chỉ đổi được họ tên, danh số, ảnh đại diện; các cột còn lại giữ nguyên giá trị cũ.
-- Admin, hàm admin-users và SQL Editor không bị giới hạn.
create or replace function public.hse_protect_profile()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if auth.uid() is not null and not public.hse_is_admin() then
    new.id := old.id;
    new.username := old.username;
    new.role := old.role;
    new.perms := old.perms;
    new."capPhatUnits" := old."capPhatUnits";
    new."ktUnits" := old."ktUnits";
    new.active := old.active;
    new."pendingApproval" := old."pendingApproval";
    new.created := old.created;
  end if;
  return new;
end;
$function$;

drop trigger if exists hse_protect_profile on public.profiles;
create trigger hse_protect_profile
  before update on public.profiles
  for each row execute function public.hse_protect_profile();

-- ── Mục 3b: các bảng ai cũng ghi được ───────────────────────────────────
-- Bảng size: ai cũng xem, chỉ Admin sửa (đúng như giao diện hiện nay)
drop policy if exists size_chart_all on public."CapPhatBHLD_BangSize";
create policy size_chart_sel on public."CapPhatBHLD_BangSize"
  for select to anon, authenticated using (true);
create policy size_chart_admin on public."CapPhatBHLD_BangSize"
  for all to authenticated using (public.hse_is_admin()) with check (public.hse_is_admin());

-- Bảng dữ liệu thử: chỉ Admin và User đang hoạt động
drop policy if exists test_baseline_all on public."CapPhatBHLD_Test";
create policy test_baseline_write on public."CapPhatBHLD_Test"
  for all to authenticated using (public.hse_can_write()) with check (public.hse_can_write());

-- Xác nhận báo cháy: trước đây tài khoản chờ duyệt cũng ghi và xoá được
alter policy htbctd_xacnhan_insert on public."HTBCTD_XacNhan" with check (public.hse_can_write());
alter policy htbctd_xacnhan_update on public."HTBCTD_XacNhan"
  using (public.hse_can_write()) with check (public.hse_can_write());
alter policy htbctd_xacnhan_delete on public."HTBCTD_XacNhan" using (public.hse_can_write());

commit;
