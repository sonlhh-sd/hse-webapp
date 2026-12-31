-- Đưa về trạng thái trước bao_mat_muc_1_3.sql. CHÚ Ý: mở lại các lỗ hổng.
-- Chỉ chạy phần liên quan tới chức năng bị hỏng, không cần chạy cả file.

begin;

-- Mục 1
grant execute on function public.bootstrap_admin(text) to public, anon, authenticated;

-- Mục 2
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uname text := coalesce(meta->>'username', split_part(new.email,'@',1));
begin
  insert into public.profiles (id, username, fullname, "danhSo", role, perms, "capPhatUnits", active, "pendingApproval")
  values (
    new.id,
    uname,
    coalesce(meta->>'fullname',''),
    coalesce(meta->>'danhSo',''),
    coalesce(meta->>'role','viewer'),
    coalesce((meta->'perms'), '[]'::jsonb),
    coalesce((meta->'capPhatUnits'), '[]'::jsonb),
    coalesce((meta->>'active')::boolean, false),
    coalesce((meta->>'pendingApproval')::boolean, true)
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

-- Mục 3a
drop trigger if exists hse_protect_profile on public.profiles;
drop function if exists public.hse_protect_profile();

-- Mục 3b
drop policy if exists size_chart_sel on public."CapPhatBHLD_BangSize";
drop policy if exists size_chart_admin on public."CapPhatBHLD_BangSize";
create policy size_chart_all on public."CapPhatBHLD_BangSize" for all to public using (true) with check (true);
drop policy if exists test_baseline_write on public."CapPhatBHLD_Test";
create policy test_baseline_all on public."CapPhatBHLD_Test" for all to public using (true) with check (true);
alter policy htbctd_xacnhan_insert on public."HTBCTD_XacNhan" with check (true);
alter policy htbctd_xacnhan_update on public."HTBCTD_XacNhan" using (true) with check (true);
alter policy htbctd_xacnhan_delete on public."HTBCTD_XacNhan" using (true);

commit;
