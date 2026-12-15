"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Role } from "@/lib/permissions";
import { createContributor, deleteGroup, issueContributorCode, revokeContributorCode, updateContributor } from "../actions";
import { Field, Notice, Pill, btnDanger, btnPrimary, btnSecondary, btnSmall, inputCls } from "./ui";

export interface ContributorValues {
  id?: string;
  display_name: string;
  team: string;
  role_label: string;
  cohort: string;
  show: boolean;
  role: Role;
  has_code?: boolean;
  is_sample?: boolean;
  /** 개인(person) / 단체(group) — 만들 때 정하고 바꾸지 않는다 */
  kind: "person" | "group";
  /** 단체 구성원 id (고른 순서 = 표기 순서). 개인은 빈 배열 */
  member_ids: string[];
}

/** 단체 구성원으로 고를 수 있는 개인 기여자 */
export interface PersonPick {
  id: string;
  display_name: string;
}

type Result = { ok: boolean; message?: string } | null;

/** 단체 칸: 이름 · 구성원(개인 기여자 체크 — 누른 순서가 표기 순서) · 명단 보이기. 로그인 관련 칸(권한·코드)은 없다 */
function GroupFields({
  v,
  set,
  people,
}: {
  v: ContributorValues;
  set: (p: Partial<ContributorValues>) => void;
  people: PersonPick[];
}) {
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  const toggle = (id: string) =>
    set({ member_ids: v.member_ids.includes(id) ? v.member_ids.filter((x) => x !== id) : [...v.member_ids, id] });
  const order = v.member_ids.map((id) => names.get(id)).filter(Boolean);
  return (
    <>
      <Field label="단체 이름 *" hint="공개 화면 글쓴이 자리에 이 이름이 크게 보여요. 예: 심화과정 1조">
        <input value={v.display_name} onChange={(e) => set({ display_name: e.target.value })} className={inputCls} required />
      </Field>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">구성원 (누른 순서대로 표기돼요)</legend>
        {people.length === 0 ? (
          <p className="text-sm text-muted">개인 기여자가 아직 없어요.</p>
        ) : (
          <div className="grid grid-cols-2 gap-1">
            {people.map((p) => (
              <label key={p.id} className="inline-flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={v.member_ids.includes(p.id)} onChange={() => toggle(p.id)} className="size-5" />
                {p.display_name}
              </label>
            ))}
          </div>
        )}
        <p className="text-xs text-muted">표기 순서: {order.length ? order.join("·") : "구성원 없음"}</p>
      </fieldset>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={v.show} onChange={(e) => set({ show: e.target.checked })} className="size-5" />
        「만든 사람들」에 단체 보이기
      </label>
    </>
  );
}

function Fields({ v, set }: { v: ContributorValues; set: (p: Partial<ContributorValues>) => void }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field label="이름 *">
          <input value={v.display_name} onChange={(e) => set({ display_name: e.target.value })} className={inputCls} required />
        </Field>
        <Field label="권한">
          <select value={v.role} onChange={(e) => set({ role: e.target.value as ContributorValues["role"] })} className={inputCls}>
            <option value="member">참여자 (입력·확인)</option>
            <option value="editor">편집 (입력·이야기 검토·공개)</option>
            <option value="owner">운영 (전체)</option>
          </select>
        </Field>
        <Field label="팀">
          <input value={v.team} onChange={(e) => set({ team: e.target.value })} className={inputCls} placeholder="현장조사" />
        </Field>
        <Field label="역할 표기">
          <input value={v.role_label} onChange={(e) => set({ role_label: e.target.value })} className={inputCls} placeholder="영어 콘텐츠" />
        </Field>
        <Field label="기수">
          <input value={v.cohort} onChange={(e) => set({ cohort: e.target.value })} className={inputCls} placeholder="4기" />
        </Field>
      </div>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={v.show} onChange={(e) => set({ show: e.target.checked })} className="size-5" />
        「만든 사람들」에 이름 보이기
      </label>
    </>
  );
}

export function ContributorRow({ initial, isMe, people }: { initial: ContributorValues; isMe: boolean; people: PersonPick[] }) {
  if (initial.kind === "group") return <GroupRow initial={initial} people={people} />;
  return <PersonRow initial={initial} isMe={isMe} />;
}

function GroupRow({ initial, people }: { initial: ContributorValues; people: PersonPick[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<ContributorValues>) => setV((x) => ({ ...x, ...p }));
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  const members = initial.member_ids.map((id) => names.get(id)).filter(Boolean);

  const save = () =>
    start(async () => {
      const r = await updateContributor(initial.id!, v);
      setResult(r);
      if (r.ok) router.refresh();
    });
  const remove = () => {
    if (!window.confirm(`단체 「${initial.display_name}」을 지울까요? 이 단체로 표기하던 이야기는 글쓴이 이름으로 돌아가요.`)) return;
    start(async () => {
      const r = await deleteGroup(initial.id!);
      setResult(r);
      if (r.ok) router.refresh();
    });
  };

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-bold">{initial.display_name}</span>
        <Pill tone="info">단체</Pill>
        {!initial.show ? <Pill tone="muted">명단 숨김</Pill> : null}
        {initial.is_sample ? <Pill tone="muted">샘플</Pill> : null}
      </div>
      <p className="text-sm text-muted">{members.length ? `구성원 ${members.join("·")}` : "구성원 없음"}</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnSmall} onClick={() => setOpen((o) => !o)}>
          {open ? "닫기" : "고치기"}
        </button>
      </div>
      {open ? (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <GroupFields v={v} set={set} people={people} />
          <button type="button" className={btnSecondary} disabled={pending} onClick={save}>
            저장
          </button>
          <button type="button" className={btnDanger} disabled={pending} onClick={remove}>
            단체 지우기
          </button>
        </div>
      ) : null}
      <Notice result={result} />
    </li>
  );
}

function PersonRow({ initial, isMe }: { initial: ContributorValues; isMe: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [code, setCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<ContributorValues>) => setV((x) => ({ ...x, ...p }));

  const save = () =>
    start(async () => {
      const r = await updateContributor(initial.id!, v);
      setResult(r);
      if (r.ok) router.refresh();
    });
  const issue = () => {
    if (initial.has_code && !window.confirm(`${initial.display_name} 님 코드를 새로 만들까요? 이전 코드는 바로 안 돼요.`)) return;
    start(async () => {
      const r = await issueContributorCode(initial.id!);
      setResult(r);
      setCode(r.ok && r.data ? r.data.code : null);
      if (r.ok) router.refresh();
    });
  };
  const revoke = () => {
    if (!window.confirm(`${initial.display_name} 님 코드를 회수할까요? 바로 로그인이 풀려요.`)) return;
    start(async () => {
      const r = await revokeContributorCode(initial.id!);
      setResult(r);
      setCode(null);
      if (r.ok) router.refresh();
    });
  };

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-bold">{initial.display_name}</span>
        {initial.role === "owner" ? <Pill tone="info">운영</Pill> : null}
        {initial.role === "editor" ? <Pill tone="info">편집</Pill> : null}
        {initial.has_code ? <Pill tone="ok">코드 있음</Pill> : <Pill tone="warn">코드 없음</Pill>}
        {!initial.show ? <Pill tone="muted">명단 숨김</Pill> : null}
        {initial.is_sample ? <Pill tone="muted">샘플</Pill> : null}
        {isMe ? <span className="text-xs text-muted">(나)</span> : null}
      </div>
      <p className="text-sm text-muted">{[initial.team, initial.role_label, initial.cohort].filter(Boolean).join(" · ") || "팀·역할 없음"}</p>
      {code ? (
        <div role="status" className="rounded-lg border-2 border-sea bg-sea-soft p-3 text-center">
          <p className="text-xs text-sea">새 개인 코드 — 지금 한 번만 보여요. 본인에게만 전해 주세요.</p>
          <p className="mt-1 select-all font-mono text-2xl font-bold tracking-widest">{`${code.slice(0, 4)}-${code.slice(4)}`}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btnSmall} onClick={() => setOpen((o) => !o)}>
          {open ? "닫기" : "고치기"}
        </button>
        <button type="button" className={btnSmall} disabled={pending} onClick={issue}>
          {initial.has_code ? "코드 재발급" : "코드 발급"}
        </button>
        {initial.has_code && !isMe ? (
          <button type="button" className={btnSmall} disabled={pending} onClick={revoke}>
            코드 회수
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <Fields v={v} set={set} />
          <button type="button" className={btnSecondary} disabled={pending} onClick={save}>
            저장
          </button>
        </div>
      ) : null}
      <Notice result={result?.ok && code ? null : result} />
    </li>
  );
}

const EMPTY: ContributorValues = {
  display_name: "",
  team: "",
  role_label: "",
  cohort: "",
  show: true,
  role: "member",
  kind: "person",
  member_ids: [],
};

export function ContributorAdd({ people }: { people: PersonPick[] }) {
  const router = useRouter();
  const [v, setV] = useState(EMPTY);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createContributor(v);
          setResult(r);
          if (r.ok) {
            setV(EMPTY);
            router.refresh();
          }
        });
      }}
    >
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1" role="group" aria-label="개인 또는 단체">
        {(
          [
            ["person", "개인"],
            ["group", "단체 (조·팀)"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={v.kind === k}
            onClick={() => setV((x) => ({ ...x, kind: k }))}
            className={`min-h-11 rounded-lg text-sm font-medium ${v.kind === k ? "bg-sea text-on-sea" : "text-ink hover:bg-sea-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {v.kind === "group" ? (
        <>
          <p className="text-xs text-muted">단체는 로그인하지 않아요(코드 없음). 이야기 편집에서 「글쓴이 표기」로 골라 쓰는 이름이에요.</p>
          <GroupFields v={v} set={(p) => setV((x) => ({ ...x, ...p }))} people={people} />
        </>
      ) : (
        <Fields v={v} set={(p) => setV((x) => ({ ...x, ...p }))} />
      )}
      <Notice result={result} />
      <button type="submit" className={btnPrimary} disabled={pending}>
        {pending ? "추가 중…" : v.kind === "group" ? "단체 만들기" : "기여자 추가"}
      </button>
    </form>
  );
}
