drop policy if exists upload_post_media on storage.objects;
update storage.buckets set allowed_mime_types=array['image/jpeg','video/mp4','video/webm','model/stl','model/3mf'] where id='nexora-media';
alter table public.posts drop constraint posts_check;
alter table public.posts add constraint posts_check check(media is null or (
 split_part(media,'/',1)=author_id::text and media ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|mp4|webm|stl|3mf)$'));
