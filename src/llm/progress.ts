/**
 * 진행 중인 AI 작업의 진행률을 화면 밖(안드로이드 알림)으로 알린다 (v0.168).
 * 화면의 진행 표시가 매 0.5초 알려 주고, 알림 쪽(native/app.ts)이 받아 1초에 한 번 고친다.
 * 여러 작업이 함께 돌면 가장 최근에 알린 것을 보여 준다.
 */
export interface WorkProgress {
  /** 무슨 작업인지 — 「카드로 세계관 만들기」 */
  title: string;
  /** 지금 단계 — 「인물 찾는 중…」 */
  stage: string;
  /** 0~100, 모르면 -1 */
  pct: number;
  /** 시작 시각 (ms) — 걸린 시간 */
  start: number;
}

type Sink = (p: WorkProgress | null) => void;
let sink: Sink | null = null;
const live = new Map<number, WorkProgress & { at: number }>();
let seq = 0, tick = 0;

export function setProgressSink(f: Sink | null) { sink = f; }

function emit() {
  if (!sink) return;
  let best: (WorkProgress & { at: number }) | null = null;
  for (const p of live.values()) if (!best || p.at > best.at) best = p;
  sink(best ? { title: best.title, stage: best.stage, pct: best.pct, start: best.start } : null);
}

/** 진행 표시 하나 — 같은 id로 고치고, 끝나면 clear */
export function progressSlot() {
  const id = ++seq;
  return {
    report(p: WorkProgress) {
      const prev = live.get(id);
      if (prev && prev.stage === p.stage && prev.pct === p.pct && prev.title === p.title) return;
      live.set(id, { ...p, at: ++tick });
      emit();
    },
    clear() { if (live.delete(id)) emit(); },
  };
}

/** 긴 AI 응답을 기다리는 동안 다음 단계 쪽으로 천천히 차오르는 진행률 */
export function creepPercent(pct: { at: number; next: number; since: number }, halfLife = 45000, now = Date.now()) {
  const creep = pct.at + (pct.next - pct.at) * (1 - Math.exp(-(now - pct.since) / halfLife)) * 0.9;
  return Math.min(100, Math.round(creep));
}
