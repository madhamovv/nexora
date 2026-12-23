begin;
insert into auth.users(id,raw_app_meta_data)
select gen_random_uuid(),jsonb_build_object('nexora_mode','username','handle','nxqa_69ae32_'||i) from generate_series(1,3) i;
insert into nexora_private.moderators(account) select id from public.profiles where name='nxqa_69ae32_3';
set local role authenticated;
do $$
declare k bigint;
begin
 perform set_config('request.jwt.claim.sub',(select id::text from public.profiles where name='nxqa_69ae32_1'),true);
 insert into public.support_requests(body) values('Test') returning id into k;
 update public.support_requests set answer='invalid' where id=k;
 if found then raise exception 'self reply'; end if;
 perform set_config('request.jwt.claim.sub',(select id::text from public.profiles where name='nxqa_69ae32_2'),true);
 if exists(select from public.support_requests where id=k) then raise exception 'privacy'; end if;
 perform set_config('request.jwt.claim.sub',(select id::text from public.profiles where name='nxqa_69ae32_3'),true);
 update public.support_requests set answer='received' where id=k;
 if not found then raise exception 'reply missing'; end if;
 perform set_config('request.jwt.claim.sub',(select id::text from public.profiles where name='nxqa_69ae32_1'),true);
 if not exists(select from public.support_requests where id=k and answer='received') then raise exception 'answer missing'; end if;
end $$;
select 'support tests passed' as result;
rollback;
