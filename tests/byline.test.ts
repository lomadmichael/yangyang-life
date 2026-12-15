import { describe, expect, it } from "vitest";
import { bylineGroupAllowed, parseBylineGroupId, seesAllGroups, storyByline } from "../src/lib/byline";

const G1 = "00000000-0000-4000-8000-0000000000a1";
const G2 = "00000000-0000-4000-8000-0000000000a2";

describe("storyByline (글쓴이 표기 판정)", () => {
  it("개인: 이름 · 팀 (지금까지와 같다)", () => {
    expect(storyByline({ author_name: "조연우", author_team: "1조" })).toEqual({
      kind: "person",
      name: "조연우",
      detail: "1조",
      full: "조연우 · 1조",
    });
    expect(storyByline({ author_name: "조연우", author_team: null })?.full).toBe("조연우");
    expect(storyByline({ author_name: "조연우", author_team: null, byline_kind: "person", byline_name: null, byline_members: [] })?.full).toBe("조연우");
  });

  it("단체: 단체 이름 + 구성원 가운뎃점 연결", () => {
    const b = storyByline({
      author_name: "조연우",
      author_team: "1조",
      byline_kind: "group",
      byline_name: "심화과정 1조",
      byline_members: ["조연우", "문수연", "김준호"],
    });
    expect(b).toEqual({ kind: "group", name: "심화과정 1조", detail: "조연우·문수연·김준호", full: "심화과정 1조 · 조연우·문수연·김준호" });
  });

  it("단체인데 구성원이 없으면 단체 이름만, 빈 이름은 거른다", () => {
    expect(storyByline({ author_name: "조연우", author_team: null, byline_kind: "group", byline_name: "1조", byline_members: [] })?.full).toBe("1조");
    expect(storyByline({ author_name: null, author_team: null, byline_kind: "group", byline_name: "1조", byline_members: null })?.full).toBe("1조");
    expect(storyByline({ author_name: null, author_team: null, byline_kind: "group", byline_name: "1조", byline_members: [" ", "문수연"] })?.full).toBe(
      "1조 · 문수연",
    );
  });

  it("단체 이름이 비면(단체가 지워짐 등) 개인 표기로 돌아간다", () => {
    expect(storyByline({ author_name: "조연우", author_team: "1조", byline_kind: "group", byline_name: "  ", byline_members: ["문수연"] })?.full).toBe(
      "조연우 · 1조",
    );
  });

  it("0005 이전 행(byline 칸 없음)·글쓴이 없음", () => {
    expect(storyByline({ author_name: "조연우", author_team: "1조" })?.kind).toBe("person");
    expect(storyByline({ author_name: null, author_team: null })).toBeNull();
    expect(storyByline({ author_name: null, author_team: "1조" })?.full).toBe("1조");
  });
});

describe("parseBylineGroupId", () => {
  it("빈 값은 개인 표기(null), uuid 만 받는다", () => {
    expect(parseBylineGroupId(undefined)).toBeNull();
    expect(parseBylineGroupId(null)).toBeNull();
    expect(parseBylineGroupId("")).toBeNull();
    expect(parseBylineGroupId("  ")).toBeNull();
    expect(parseBylineGroupId(` ${G1} `)).toBe(G1);
    expect(parseBylineGroupId("1조")).toBe(false);
    expect(parseBylineGroupId(123)).toBe(false);
    expect(parseBylineGroupId([G1])).toBe(false);
  });
});

describe("bylineGroupAllowed (단체 표기 권한)", () => {
  const base = { requested: G1, current: null, isGroup: true, isMember: false };

  it("개인 표기는 누구나", () => {
    expect(bylineGroupAllowed({ ...base, role: "member", requested: null })).toBe(true);
  });

  it("owner·editor 는 아무 단체나, member 는 자기가 구성원인 단체만", () => {
    expect(seesAllGroups("owner")).toBe(true);
    expect(seesAllGroups("editor")).toBe(true);
    expect(seesAllGroups("member")).toBe(false);
    expect(bylineGroupAllowed({ ...base, role: "owner" })).toBe(true);
    expect(bylineGroupAllowed({ ...base, role: "editor" })).toBe(true);
    expect(bylineGroupAllowed({ ...base, role: "member" })).toBe(false);
    expect(bylineGroupAllowed({ ...base, role: "member", isMember: true })).toBe(true);
  });

  it("단체가 아닌 행(개인·없는 id)은 owner 라도 안 된다", () => {
    expect(bylineGroupAllowed({ ...base, role: "owner", isGroup: false })).toBe(false);
  });

  it("지금 걸린 단체를 그대로 두는 것은 member 도 된다, 다른 단체로 바꾸는 건 검사", () => {
    expect(bylineGroupAllowed({ ...base, role: "member", current: G1 })).toBe(true);
    expect(bylineGroupAllowed({ ...base, role: "member", requested: G2, current: G1 })).toBe(false);
  });
});
