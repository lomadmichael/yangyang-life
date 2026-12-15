import type { Role } from "./permissions";

// 이야기 글쓴이 표기 — 개인(author_id 의 이름 · 팀) 또는 단체(단체 이름 · 구성원). 판정은 이 파일 한 곳.
// author_id(로그인한 작성자 = 수정 권한)와 표기(byline_group_id)는 따로다. 단체 표기는 보여 주기만 바꾼다.

export type BylineKind = "person" | "group";

/** 공개 뷰(stories_public)에서 오는 글쓴이 칸 — 0005 이전 행·미리보기에서는 byline_* 가 없을 수 있다 */
export interface BylineSource {
  author_name: string | null;
  author_team: string | null;
  byline_kind?: BylineKind | null;
  byline_name?: string | null;
  byline_members?: string[] | null;
}

export interface Byline {
  kind: BylineKind;
  /** 강조할 이름 — 개인 이름 또는 단체 이름 */
  name: string;
  /** 덧붙임 — 개인은 팀, 단체는 구성원을 가운뎃점(·)으로 이은 것. 없으면 "" */
  detail: string;
  /** 한 줄 표기 「이름 · 덧붙임」 */
  full: string;
}

const clean = (v: string | null | undefined): string => (typeof v === "string" ? v.trim() : "");

/**
 * 글쓴이 표기. 단체 표기면 「심화과정 1조 · 조연우·문수연·김준호」, 개인이면 「이름 · 팀」.
 * 단체 이름이 비었으면(단체가 지워짐 등) 개인 표기로 돌아간다. 둘 다 없으면 null.
 * 구성원 중 「만든 사람들」 숨김(show=false)은 뷰가 이미 뺀다 — 여기서는 받은 배열의 빈 값만 거른다.
 */
export function storyByline(s: BylineSource): Byline | null {
  const groupName = clean(s.byline_name);
  if (s.byline_kind === "group" && groupName) {
    const detail = (s.byline_members ?? []).map(clean).filter(Boolean).join("·");
    return { kind: "group", name: groupName, detail, full: detail ? `${groupName} · ${detail}` : groupName };
  }
  const name = clean(s.author_name);
  const team = clean(s.author_team);
  if (!name) return team ? { kind: "person", name: team, detail: "", full: team } : null;
  return { kind: "person", name, detail: team, full: team ? `${name} · ${team}` : name };
}

// ── 관리: 이야기에 단체 표기를 걸 수 있는지 ─────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 폼에서 온 단체 id — 빈 값·null 은 개인 표기(null), uuid 가 아니면 거절(false) */
export function parseBylineGroupId(v: unknown): string | null | false {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s) return null;
  return UUID_RE.test(s) ? s : false;
}

/** 고를 수 있는 단체 범위: owner·editor 는 모든 단체, member 는 자기가 구성원인 단체만 */
export function seesAllGroups(role: Role): boolean {
  return role === "owner" || role === "editor";
}

/**
 * 저장할 단체 표기가 허용되는지 (서버 액션이 DB 값으로 다시 판정한다 — 브라우저 값은 믿지 않음).
 * - 개인 표기(null)는 언제나 된다.
 * - 지금 걸려 있는 단체를 그대로 두는 것은 된다(편집이 걸어 준 단체를 member 가 다른 칸만 고쳐 저장할 때).
 * - 새로 거는 단체는 실제 단체여야 하고, member 는 자기가 구성원인 단체만.
 */
export function bylineGroupAllowed(p: {
  role: Role;
  requested: string | null;
  current: string | null;
  isGroup: boolean;
  isMember: boolean;
}): boolean {
  if (p.requested === null) return true;
  if (p.requested === p.current) return true;
  if (!p.isGroup) return false;
  return seesAllGroups(p.role) || p.isMember;
}
