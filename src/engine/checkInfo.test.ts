import { describe, expect, it } from 'vitest';
import { createCharacter, suggestedStandardArray } from './character/sheet';
import { checkInfo, difficultyWord } from './checkInfo';

describe('선택지 판정 정보 (v0.173)', () => {
  const fighter = createCharacter({ name: '나', classId: 'fighter', method: 'standard', abilities: suggestedStandardArray('fighter'), skills: ['athletics', 'perception'] });
  it('실제 기술과 능력치를 보여 준다 (힘 접근법이어도 위협은 매력)', () => {
    const i = checkInfo(fighter, 'intimidation', 'hard')!;
    expect(i.label).toBe('위협(매력)');
    expect(i.dc).toBe(20);
    expect(i.difficulty).toBe('어려움');
    expect(i.success).toBeLessThanOrEqual(20);
    expect(i.notFail!).toBeGreaterThan(i.success!);
  });
  it('DC 단계가 없으면 난이도를 보이지 않는다', () => {
    const i = checkInfo(fighter, 'athletics')!;
    expect(i.label).toBe('운동(근력)');
    expect(i.proficient).toBe(true);
    expect(i.dc).toBeUndefined();
    expect(checkInfo(fighter, 'nope')).toBeUndefined();
  });
  it('확률은 5~95%, 난이도 단어', () => {
    expect(checkInfo(fighter, 'athletics', 'very_easy')!.success).toBe(95);
    expect(checkInfo(fighter, 'arcana', 'nearly_impossible')!.success).toBe(5);
    expect(difficultyWord(15)).toBe('보통');
  });
});
