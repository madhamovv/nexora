-- Only the registration function's server role can claim a signup slot.
create table public.signup_windows (
    fingerprint text primary key,
    started timestamptz not null default now(),
    attempts integer not null default 1
);
alter table public.signup_windows enable row level security;
revoke all on public.signup_windows from public, anon, authenticated;
grant select,insert,update,delete on public.signup_windows to service_role;
create policy backend_only on public.signup_windows for all to service_role using(true) with check(true);
create function public.take_signup_slot(fingerprint_key text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare hits integer;
begin
 delete from public.signup_windows where started < now()-interval '1 hour';
 insert into public.signup_windows as w(fingerprint) values(fingerprint_key)
 on conflict(fingerprint) do update set attempts=w.attempts+1 returning attempts into hits;
 return hits<=10;
end $$;
revoke all on function public.take_signup_slot(text) from public,anon,authenticated;
grant execute on function public.take_signup_slot(text) to service_role;

-- Reserve the name transactionally. Only the Auth admin API can set app_metadata.
create function nexora_private.reserve_username() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'nexora_mode'='username' then
  insert into public.profiles(id,name) values(new.id,new.raw_app_meta_data->>'handle');
 end if;
 return new;
end $$;
revoke all on function nexora_private.reserve_username() from public,anon,authenticated;
create trigger reserve_nexora_username after insert on auth.users for each row
execute function nexora_private.reserve_username();
-- GoTrue can attach app metadata after the initial insert.
create trigger complete_nexora_username after update of raw_app_meta_data on auth.users for each row
when (new.raw_app_meta_data->>'nexora_mode'='username' and old.raw_app_meta_data->>'nexora_mode' is distinct from 'username')
execute function nexora_private.reserve_username();
