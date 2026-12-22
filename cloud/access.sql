-- User-facing roles cannot enlist or inspect moderators.
create policy no_client_access on nexora_private.moderators for all to anon,authenticated using(false) with check(false);
-- Keep one DELETE policy per table. The moderator check only runs on delete.
drop policy posts_remove on public.posts;
drop policy mod_remove_post on public.posts;
create policy posts_remove on public.posts for delete to authenticated using(author_id=(select auth.uid()) or (select nexora_private.is_mod()));
drop policy comments_remove on public.comments;
drop policy mod_remove_comment on public.comments;
create policy comments_remove on public.comments for delete to authenticated using(author_id=(select auth.uid()) or (select nexora_private.is_mod()));
