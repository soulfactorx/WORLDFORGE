import { useEffect, useRef } from 'react';
import { progressSlot } from '../llm/progress';

/** 화면의 진행 표시를 안드로이드 알림에도 보낸다 (웹에서는 받는 곳이 없어 아무 일도 하지 않는다) */
export function useWorkNotice(title: string, stage: string, pct: number, start: number) {
  const slot = useRef<ReturnType<typeof progressSlot> | null>(null);
  if (!slot.current) slot.current = progressSlot();
  useEffect(() => {
    if (stage) slot.current!.report({ title, stage, pct, start: start || Date.now() });
    else slot.current!.clear();
  }, [title, stage, pct, start]);
  useEffect(() => () => slot.current?.clear(), []);
}
