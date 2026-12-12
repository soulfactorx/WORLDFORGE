import { describe, expect, it } from 'vitest';
import { sampleWorld } from '../data/sample-world';
import { legacyCharacter } from '../engine/character/sheet';
import { applyEvent, replay, type GameState } from '../engine/state/state';
import { autoFightEvents, beginEncounterAnywhere, minorFight } from './combat';
import { startEvents } from './turn';

const start = (seed: number) => replay(startEvents(sampleWorld, legacyCharacter('나'), seed).map((event, seq) => ({ saveId: 's', seq, turn: 0, event })));
const apply = (s: GameState, evs: ReturnType<typeof autoFightEvents>['events']) => evs.reduce((x, e) => applyEvent(x, e, x.turn), s);

describe('자동 전투 (v0.112)', () => {
  it('엔진이 대신 싸워 끝내거나, 위험해지면 멈춘다 — 같은 주사위면 같은 결과', () => {
    let ended = 0, stopped = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = start(seed);
      s = apply(s, beginEncounterAnywhere(sampleWorld, s, 'enc/clearing-wolves', 1));
      if (!s.combat) continue;
      expect(minorFight(sampleWorld, s.combat)).toBe(true);
      const a = autoFightEvents(sampleWorld, s);
      expect(autoFightEvents(sampleWorld, s)).toEqual(a);
      const after = apply(s, a.events);
      if (a.stopped) { stopped++; expect(after.combat && !after.combat.outcome).toBeTruthy(); }
      else { ended++; expect(a.events.some((e) => e.type === 'combat_ended')).toBe(true); }
    }
    expect(ended + stopped).toBeGreaterThan(0);
    expect(ended).toBeGreaterThan(0);
  });

  it('v0.173: 다쳤으면 보너스 행동 회복(재기의 바람)을 먼저 쓰고, 적의 한 방에 쓰러질 수 있으면 멈춘다', async () => {
    const { handOf, biggestHit, diceMax } = await import('../engine/combat/combat');
    const { createCharacter, suggestedStandardArray } = await import('../engine/character/sheet');
    const fighter = () => createCharacter({ name: '나', classId: 'fighter', method: 'standard', abilities: suggestedStandardArray('fighter'), skills: ['athletics', 'perception'] });
    expect(diceMax('2d6+3')).toBe(15);
    expect(diceMax('1d4-1')).toBe(3);
    let healed = 0;
    for (let seed = 1; seed <= 8; seed++) {
      let s = replay(startEvents(sampleWorld, fighter(), seed).map((event, seq) => ({ saveId: 's', seq, turn: 0, event })));
      s = apply(s, beginEncounterAnywhere(sampleWorld, s, 'enc/clearing-wolves', 1));
      if (!s.combat) continue;
      const me = s.combat.combatants.player!;
      if (!handOf(me).some((c) => c.id === 'fighter/second_wind')) continue;
      // 플레이어 차례가 아닐 수 있으니, 자동 전투가 처음 고르는 플레이어 행동을 본다
      me.hp = Math.max(Math.ceil(me.maxHp * 0.45), Math.ceil(me.maxHp / 3) + 1);
      const a = autoFightEvents(sampleWorld, s);
      const first = a.events.find((e) => e.type === 'combat_action' && e.actorId === 'player');
      if (first?.type === 'combat_action') { expect(first.cardId).toBe('fighter/second_wind'); healed++; }
      // 멈췄다면 위험해서다: HP 40% 이하이거나 한 방에 쓰러질 수 있다
      const after = apply(s, a.events);
      if (a.stopped && after.combat) {
        const p = after.combat.combatants.player!;
        expect(p.hp <= p.maxHp * 0.4 || p.hp <= biggestHit(after.combat, 'player')).toBe(true);
      }
    }
    expect(healed).toBeGreaterThan(0);
  });
});
