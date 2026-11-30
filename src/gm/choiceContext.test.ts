import { describe, expect, it } from 'vitest';
import { sampleWorld } from '../data/sample-world';
import { legacyCharacter } from '../engine/character/sheet';
import { replay } from '../engine/state/state';
import { stakeOptions } from '../engine/stakes';
import type { WorldPackage } from '../engine/schema';
import { presentCharacters } from './context';
import { choiceTailRules, guideEvent, guideFieldRules, guideMaterials, splitTail, TAIL_MARK } from './guide';
import { startEvents } from './turn';

/** v0.170: 선택지가 지금 장면에서 벗어나지 않게 — 맥락이 먼저, 걸린 것은 실제로 건드릴 때만 */
const start = (w: WorldPackage = sampleWorld) => replay(startEvents(w, legacyCharacter('나'), 7).map((event, seq) => ({ saveId: 's', seq, turn: 0, event })));

describe('선택지 맥락 (v0.170)', () => {
  it('선택지 재료의 걸린 것에는 이 자리 인물의 세력만 (멀리 있는 세력은 빠진다)', () => {
    const far = { id: 'fac/far-away', name: '먼 바다의 상회', description: '', relations: {} } as unknown as NonNullable<WorldPackage['factions']>[number];
    const w = { ...sampleWorld, factions: [...(sampleWorld.factions ?? []), far] } as WorldPackage;
    const s = start(w);
    const present = presentCharacters(w, s);
    expect(stakeOptions(w, s, present).map((o) => o.id)).toContain('side:fac/far-away');
    expect(stakeOptions(w, s, present, { scene: true }).map((o) => o.id)).not.toContain('side:fac/far-away');
    expect(guideMaterials(w, s)).not.toContain('side:fac/far-away');
  });

  it('지침: 맥락 > 다양함 > 성격·걸린 것, 선택지마다 hook을 먼저, 걸린 것은 맞을 때만 (빈 글 허용)', () => {
    for (const rules of [choiceTailRules(), guideFieldRules()]) {
      expect(rules).toContain('우선순위: ① 맥락');
      expect(rules).toContain('hook');
      expect(rules).toContain('같은 순간에 대한 서로 다른 대응');
      expect(rules).toContain('stake를 채우려고');
      expect(rules).not.toContain('stake (가장 중요)');
    }
  });

  it('hook이 붙은 선택지 꼬리도 읽고, 걸린 것이 빈 선택지는 그대로 보인다', () => {
    const s = start();
    const json = { summary: '상황', suggestion: '한마디', choices: [
      { hook: '문지기의 질문', text: '문지기에게 이름을 댄다', skill: '', kind: 'advance', scene: '', stake: '', option: '' },
      { hook: '문지기의 질문', text: '모른 척 웃으며 되묻는다', skill: 'deception', kind: 'bond', scene: '', stake: '', option: '' },
      { hook: '닫힌 문', text: '문틈으로 안을 엿본다', skill: 'perception', kind: 'bold', scene: '', stake: 'escalate', option: '' },
      { hook: '문지기의 창', text: '창끝을 손가락으로 툭 밀어 본다', skill: '', kind: 'probe', scene: '', stake: '', option: '' },
    ] };
    const { narration, tail } = splitTail(`문지기가 창을 고쳐 쥐며 묻는다.\n\n${TAIL_MARK}\n${JSON.stringify(json)}`);
    expect(narration).toContain('문지기');
    expect(tail?.choices[0]?.hook).toBe('문지기의 질문');
    const ev = guideEvent(sampleWorld, s, tail);
    expect(ev?.type === 'gm_guide' && ev.choices.slice(0, 4)).toEqual(json.choices.map((c) => c.text));
  });
});
