create table public.profiles (
 id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 name text unique not null check(name ~ '^[a-z0-9_]{3,24}$'),
 bio text not null default '' check(length(bio)<=240)
);
create table public.posts (
 id integer generated always as identity primary key,
 author_id uuid not null default auth.uid() references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 1 and 100),
 body text not null check(length(trim(body)) between 1 and 2000),
 topic text not null check(topic in ('Robotics','Programming','Electronics','AI','Aerospace','3D Printing','Other')),
 created timestamptz not null default now()
);
create table public.comments (
 id integer generated always as identity primary key,
 post integer not null references public.posts on delete cascade,
 author_id uuid not null default auth.uid() references public.profiles on delete cascade,
 body text not null check(length(trim(body)) between 1 and 2000),
 created timestamptz not null default now()
);
create table public.votes (
 post integer references public.posts on delete cascade,
 author_id uuid default auth.uid() references public.profiles on delete cascade,
 value smallint not null check(value in (-1,1)),
 primary key(post,author_id)
);
create table public.follows (
 fan uuid default auth.uid() references public.profiles on delete cascade,
 target uuid references public.profiles on delete cascade,
 primary key(fan,target),check(fan<>target)
);
create index on public.comments(post,id);
create index on public.comments(author_id);
create index on public.posts(author_id);
create index on public.votes(author_id);
create index on public.follows(target);
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.votes enable row level security;
alter table public.follows enable row level security;
revoke all on public.profiles, public.posts, public.comments, public.votes, public.follows from anon, authenticated, public;
grant select on public.profiles,public.posts,public.comments,public.votes to anon,authenticated;
grant select,insert,delete on public.follows to authenticated;
grant insert(name),update(bio) on public.profiles to authenticated;
grant insert(title,body,topic),delete on public.posts to authenticated;
grant insert(post,body),delete on public.comments to authenticated;
grant insert,update,delete on public.votes to authenticated;
create policy profiles_read on public.profiles for select using(true);
create policy profiles_insert on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy profiles_edit on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy posts_read on public.posts for select using(true);
create policy posts_add on public.posts for insert to authenticated with check(author_id=(select auth.uid()));
create policy posts_remove on public.posts for delete to authenticated using(author_id=(select auth.uid()));
create policy comments_read on public.comments for select using(true);
create policy comments_add on public.comments for insert to authenticated with check(author_id=(select auth.uid()));
create policy comments_remove on public.comments for delete to authenticated using(author_id=(select auth.uid()));
create policy votes_read on public.votes for select using(true);
create policy votes_add on public.votes for insert to authenticated with check(author_id=(select auth.uid()));
create policy votes_edit on public.votes for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
create policy votes_remove on public.votes for delete to authenticated using(author_id=(select auth.uid()));
create policy own_follows on public.follows for all to authenticated using(fan=(select auth.uid())) with check(fan=(select auth.uid()));
create view public.timeline with (security_invoker=true) as
select p.*,u.name as author,u.bio,
 (select count(*) from public.comments c where c.post=p.id) as comments,
 (select coalesce(sum(value),0) from public.votes v where v.post=p.id) as score,
 (select value from public.votes v where v.post=p.id and v.author_id=(select auth.uid())) as mine
from public.posts p join public.profiles u on u.id=p.author_id;
grant select on public.timeline to anon,authenticated;
