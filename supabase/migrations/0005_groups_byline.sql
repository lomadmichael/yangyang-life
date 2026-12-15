-- 0005: 기여자 「개인 / 단체」 + 이야기 글쓴이를 단체로 표기
--
-- ⚠️ 적용: 형님(소유자)이 Supabase SQL 편집기에서 이 파일 전체를 실행한다. **앱 배포 전에 먼저** —
--    새 앱 코드가 contributors_public.kind·members, stories_public.byline_* 칸과 stories.byline_group_id 를 읽고 쓴다.
--
-- 무엇이 바뀌나
--   1) contributors.kind: 'person'(기본, 지금까지의 모든 행) / 'group'(조·팀 같은 단체).
--      단체는 로그인하지 않는다 — 앱이 단체에는 코드 발급을 막는다(access_code_hash 는 늘 null).
--   2) contributor_members: 단체 ↔ 구성원(개인 기여자) 연결. sort = 표기 순서.
--      원본 표라 0002 모델 그대로 anon/authenticated 권한 0, RLS 켜 둔 채 정책 0개(쓰기·읽기는 service role 만).
--   3) stories.byline_group_id: 이 이야기의 글쓴이 표기를 단체로. null 이면 지금처럼 개인(author_id) 표기.
--      author_id(로그인한 작성자 = 수정 권한 판단)는 그대로 둔다. 단체를 지우면 개인 표기로 돌아간다(set null).
--   4) 공개 뷰(create or replace — 기존 칸 이름·순서·타입 그대로, 새 칸은 맨 끝에만):
--      * contributors_public + kind, members(단체의 구성원 중 show=true 인 개인 이름, sort 순. 개인 행은 빈 배열)
--      * stories_public + byline_kind('person'/'group'), byline_name(단체 이름), byline_members(구성원 이름 배열)
--        단체 이름은 글쓴이 이름과 같은 원칙으로 단체의 show 와 무관하게 표기, 구성원은 show=true 인 개인만.
--
-- 되돌리기: 이 파일 맨 아래 「되돌리기 SQL」 주석 블록 (앱을 0005 이전 코드로 먼저 되돌린 뒤 실행).
--
-- 한 트랜잭션: 중간에 하나라도 실패하면 전부 되돌린다.

begin;

-- ───────────────────────── 1) 기여자 종류 ─────────────────────────
alter table public.contributors add column kind text not null default 'person'
  check (kind in ('person', 'group'));

-- ───────────────────────── 2) 단체 구성원 ─────────────────────────
-- 구성원이 단체(kind='group')인지·구성원이 개인인지는 서버 액션이 검사한다(check 로는 다른 행을 볼 수 없다).
create table public.contributor_members (
  group_id uuid not null references public.contributors(id) on delete cascade,
  member_id uuid not null references public.contributors(id) on delete cascade,
  sort int not null default 0,
  primary key (group_id, member_id),
  check (group_id <> member_id)
);
-- 외래키 인덱스 (성능 advisor) — group_id 는 기본키 앞칸이라 따로 안 만든다
create index contributor_members_member_id_idx on public.contributor_members (member_id);

alter table public.contributor_members enable row level security;
revoke all on public.contributor_members from anon, authenticated;

-- ───────────────────────── 3) 이야기 글쓴이 표기 ─────────────────────────
alter table public.stories add column byline_group_id uuid references public.contributors(id) on delete set null;
create index stories_byline_group_id_idx on public.stories (byline_group_id);

-- ───────────────────────── 4) 공개 뷰 ─────────────────────────
-- 「만든 사람들」: 0002 정의 그대로 + 맨 끝에 kind, members
create or replace view public.contributors_public as
select c.id, c.display_name, c.team, c.role_label, c.cohort, c.show, c.is_sample,
  c.kind,
  coalesce((
    select array_agg(p.display_name order by m.sort, p.display_name)
    from public.contributor_members m
    join public.contributors p on p.id = m.member_id
    where m.group_id = c.id and p.show = true and p.kind = 'person'
  ), '{}'::text[]) as members
from public.contributors c
where c.show = true;

-- 이야기: 0003 정의 그대로 + 맨 끝에 byline_kind, byline_name, byline_members
create or replace view public.stories_public as
select
  s.id, s.slug, s.type, s.guide_topic, s.title_ko, s.title_en, s.summary_ko, s.summary_en,
  s.cover_photo, s.visited_on, s.tags, s.blocks, s.author_id,
  c.display_name as author_name,
  c.team as author_team,
  s.published_at, s.verified_at, s.is_sample,
  case when g.id is not null then 'group' else 'person' end as byline_kind,
  g.display_name as byline_name,
  case when g.id is not null then coalesce((
    select array_agg(p.display_name order by m.sort, p.display_name)
    from public.contributor_members m
    join public.contributors p on p.id = m.member_id
    where m.group_id = g.id and p.show = true and p.kind = 'person'
  ), '{}'::text[]) else '{}'::text[] end as byline_members
from public.stories s
left join public.contributors c on c.id = s.author_id
left join public.contributors g on g.id = s.byline_group_id and g.kind = 'group'
where s.status = 'published';

alter view public.contributors_public owner to postgres;
alter view public.stories_public owner to postgres;

revoke all on public.contributors_public, public.stories_public from anon, authenticated;
grant select on public.contributors_public, public.stories_public to anon, authenticated;

commit;

-- ───────────────────────── 되돌리기 SQL ─────────────────────────
-- (앱을 0005 이전 코드로 먼저 되돌린 뒤, 아래 주석을 풀어 SQL 편집기에서 실행)
--
-- begin;
--
-- drop view public.stories_public;
-- create view public.stories_public as
-- select
--   s.id, s.slug, s.type, s.guide_topic, s.title_ko, s.title_en, s.summary_ko, s.summary_en,
--   s.cover_photo, s.visited_on, s.tags, s.blocks, s.author_id,
--   c.display_name as author_name,
--   c.team as author_team,
--   s.published_at, s.verified_at, s.is_sample
-- from public.stories s
-- left join public.contributors c on c.id = s.author_id
-- where s.status = 'published';
--
-- drop view public.contributors_public;
-- create view public.contributors_public as
-- select id, display_name, team, role_label, cohort, show, is_sample
-- from public.contributors
-- where show = true;
--
-- alter view public.stories_public owner to postgres;
-- alter view public.contributors_public owner to postgres;
-- revoke all on public.stories_public, public.contributors_public from anon, authenticated;
-- grant select on public.stories_public, public.contributors_public to anon, authenticated;
--
-- alter table public.stories drop column byline_group_id;
-- drop table public.contributor_members;
-- -- 단체 행은 kind 칸이 사라지면 개인처럼 보이므로 먼저 지운다(그 단체를 쓰던 이야기는 위에서 칸째 사라짐)
-- delete from public.contributors where kind = 'group';
-- alter table public.contributors drop column kind;
--
-- commit;
