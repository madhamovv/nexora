-- Apply once after schema.sql. No initial administrator is assigned.
create schema if not exists nexora_private;
revoke all on schema nexora_private from public,anon,authenticated;
grant usage on schema nexora_private to authenticated;
create table nexora_private.moderators(
 account uuid primary key references public.profiles(id) on delete cascade
);
alter table nexora_private.moderators enable row level security;
revoke all on nexora_private.moderators from public,anon,authenticated;
create function nexora_private.is_mod() returns boolean language sql stable security definer
 set search_path='' as $$
 select exists(select 1 from nexora_private.moderators where account=auth.uid())
$$;
revoke all on function nexora_private.is_mod() from public,anon;
grant execute on function nexora_private.is_mod() to authenticated;
create view public.my_permissions with(security_invoker=true) as select nexora_private.is_mod() as moderator;
revoke all on public.my_permissions from public,anon,authenticated;
grant select on public.my_permissions to authenticated;

create table public.blocks(
 blocker uuid default auth.uid() references public.profiles on delete cascade,
 target uuid references public.profiles on delete cascade,
 primary key(blocker,target),check(blocker<>target)
);
create index on public.blocks(target);
alter table public.blocks enable row level security;
revoke all on public.blocks from public,anon,authenticated;
grant select,insert,delete on public.blocks to authenticated;
create policy my_blocks on public.blocks for all to authenticated using(blocker=(select auth.uid())) with check(blocker=(select auth.uid()));

create table public.messages(
 id bigint generated always as identity primary key,
 sender uuid not null default auth.uid() references public.profiles on delete cascade,
 recipient uuid not null references public.profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1800),
 created timestamptz not null default now(),
 seen boolean not null default false,
 check(sender<>recipient)
);
create index on public.messages(recipient,sender,id desc);
create index on public.messages(sender,recipient,id desc);
alter table public.messages enable row level security;
revoke all on public.messages from public,anon,authenticated;
grant select, insert(recipient,body),update(seen) on public.messages to authenticated;
create policy participants on public.messages for select to authenticated using((select auth.uid()) in (sender,recipient));
create policy send_dm on public.messages for insert to authenticated with check(sender=(select auth.uid()));
create policy read_dm on public.messages for update to authenticated using(recipient=(select auth.uid())) with check(recipient=(select auth.uid()));
create function nexora_private.guard_dm() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.blocks where (blocker=new.recipient and target=new.sender) or (blocker=new.sender and target=new.recipient))
 then raise exception 'DM_DISABLED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.sender::text,1));
 if (select count(*) from public.messages where sender=new.sender and created>now()-interval '1 minute')>=40
 then raise exception 'SLOW_DOWN'; end if;
 return new;
end $$;
revoke all on function nexora_private.guard_dm() from public,anon,authenticated;
create trigger check_dm before insert on public.messages for each row execute function nexora_private.guard_dm();

create table public.alerts(
 id bigint generated always as identity primary key,
 recipient uuid not null references public.profiles on delete cascade,
 actor uuid not null references public.profiles on delete cascade,
 kind text not null check(kind in ('comment','vote','follow')),
 post integer references public.posts on delete cascade,
 reply integer references public.comments on delete cascade,
 seen boolean not null default false,
 created timestamptz not null default now()
);
create index on public.alerts(recipient,id desc);
create index on public.alerts(actor);
create index on public.alerts(post);
create index on public.alerts(reply);
create unique index alert_vote on public.alerts(actor,post) where kind='vote';
create unique index alert_follow on public.alerts(actor,recipient) where kind='follow';
alter table public.alerts enable row level security;
revoke all on public.alerts from public,anon,authenticated;
grant select,update(seen),delete on public.alerts to authenticated;
create policy my_alerts on public.alerts for all to authenticated using(recipient=(select auth.uid())) with check(recipient=(select auth.uid()));
create function nexora_private.notify_user() returns trigger language plpgsql security definer set search_path='' as $$
declare person uuid; who uuid; action text; pid integer; cid integer;
begin
 if tg_table_name='follows' then
  person:=new.target; who:=new.fan; action:='follow';
 else
  select author_id into person from public.posts where id=new.post;
  who:=new.author_id; pid:=new.post;
  if tg_table_name='votes' then
   if new.value<>1 then return new; end if;
   action:='vote';
  else action:='comment'; cid:=new.id;
  end if;
 end if;
 if person<>who and not exists(select from public.blocks where blocker=person and target=who) then
  insert into public.alerts(recipient,actor,kind,post,reply) values(person,who,action,pid,cid) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function nexora_private.notify_user() from public,anon,authenticated;
create trigger notify_reply after insert on public.comments for each row execute function nexora_private.notify_user();
create trigger notify_vote after insert or update of value on public.votes for each row execute function nexora_private.notify_user();
create trigger notify_follow after insert on public.follows for each row execute function nexora_private.notify_user();

create table public.reports(
 id bigint generated always as identity primary key,
 reporter uuid not null default auth.uid() references public.profiles on delete cascade,
 post integer references public.posts on delete cascade,
 reply integer references public.comments on delete cascade,
 reason text not null check(length(trim(reason)) between 1 and 500),
 created timestamptz not null default now(),
 resolved boolean not null default false,
 check(num_nonnulls(post,reply)=1), unique(reporter,post),unique(reporter,reply)
);
create index on public.reports(post);
create index on public.reports(reply);
alter table public.reports enable row level security;
revoke all on public.reports from public,anon,authenticated;
grant insert(post,reply,reason), select, update(resolved) on public.reports to authenticated;
create policy report_content on public.reports for insert to authenticated with check(reporter=(select auth.uid()));
create policy review_reports on public.reports for select to authenticated using((select nexora_private.is_mod()));
create policy resolve_reports on public.reports for update to authenticated using((select nexora_private.is_mod())) with check((select nexora_private.is_mod()));
create policy mod_remove_post on public.posts for delete to authenticated using((select nexora_private.is_mod()));
create policy mod_remove_comment on public.comments for delete to authenticated using((select nexora_private.is_mod()));
grant update(title,body,topic) on public.posts to authenticated;
grant update(body) on public.comments to authenticated;
create policy edit_post on public.posts for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
create policy edit_reply on public.comments for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nexora-media','nexora-media',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']);
alter table public.posts add column media text unique check(media is null or (
 split_part(media,'/',1)=author_id::text and media ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|mp4|webm)$'));
grant insert(media) on public.posts to authenticated;
create policy upload_post_media on storage.objects for insert to authenticated
 with check(bucket_id='nexora-media' and (select auth.uid())::text=split_part(name,'/',1)
 and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|mp4|webm)$'
 and exists(select 1 from public.profiles where id=(select auth.uid())));
create policy published_media on storage.objects for select to anon,authenticated using(
 bucket_id='nexora-media' and exists(select 1 from public.posts p where p.media=objects.name));
create policy manage_media on storage.objects for select to authenticated using(
 bucket_id='nexora-media' and (split_part(name,'/',1)=(select auth.uid())::text or (select nexora_private.is_mod())));
create policy remove_media on storage.objects for delete to authenticated using(
 bucket_id='nexora-media' and (split_part(name,'/',1)=(select auth.uid())::text or (select nexora_private.is_mod())));
create or replace view public.timeline with (security_invoker=true) as
select p.id,p.author_id,p.title,p.body,p.topic,p.created,u.name as author,u.bio,
 (select count(*) from public.comments c where c.post=p.id) as comments,
 (select coalesce(sum(value),0) from public.votes v where v.post=p.id) as score,
 (select value from public.votes v where v.post=p.id and v.author_id=(select auth.uid())) as mine,p.media
from public.posts p join public.profiles u on u.id=p.author_id;
create view public.inbox with(security_invoker=true) as
with thread as (select id,body,created,sender,recipient,seen,
 case when sender=auth.uid() then recipient else sender end peer from public.messages)
select distinct on (peer) thread.*,p.name,
 count(*) filter(where recipient=auth.uid() and not seen) over(partition by peer) unread
from thread join public.profiles p on p.id=thread.peer order by peer,thread.id desc;
revoke all on public.inbox from public,anon,authenticated;
grant select on public.inbox to authenticated;
