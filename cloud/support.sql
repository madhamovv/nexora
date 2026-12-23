create table public.support_requests(
 id bigint generated always as identity primary key,
 owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
 created timestamptz not null default now(),
 body text not null check(length(btrim(body)) between 1 and 1500),
 answer text check(length(btrim(answer)) between 1 and 1500)
);
create index support_owner on public.support_requests(owner_id,created desc);
alter table public.support_requests enable row level security;
revoke all on public.support_requests from public,anon,authenticated;
grant select,insert(body),update(answer) on public.support_requests to authenticated;
create policy support_read on public.support_requests for select to authenticated
 using(owner_id=(select auth.uid()) or (select nexora_private.is_mod()));
create policy support_create on public.support_requests for insert to authenticated
 with check(owner_id=(select auth.uid()) and answer is null);
create policy support_reply on public.support_requests for update to authenticated
 using((select nexora_private.is_mod()) and answer is null)
 with check((select nexora_private.is_mod()) and answer is not null);
create function nexora_private.support_staffed() returns boolean language sql stable security definer
 set search_path='' as $$ select exists(select from nexora_private.moderators) $$;
revoke all on function nexora_private.support_staffed() from public,anon;
grant execute on function nexora_private.support_staffed() to authenticated;
create view public.support_status with(security_invoker=true) as select nexora_private.support_staffed() as staffed;
revoke all on public.support_status from public,anon,authenticated;
grant select on public.support_status to authenticated;
create function nexora_private.limit_support() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext(new.owner_id::text));
 if (select count(*) from public.support_requests where owner_id=new.owner_id and created>now()-interval '1 hour')>=5
 then raise exception 'SUPPORT_LIMIT'; end if;
 return new;
end $$;
revoke all on function nexora_private.limit_support() from public,anon,authenticated;
create trigger support_limit before insert on public.support_requests for each row execute function nexora_private.limit_support();
