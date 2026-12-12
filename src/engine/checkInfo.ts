/**
 * 선택지 버튼에 보일 판정 정보 (v0.173): 실제로 굴리는 기술·능력치·보정치, 그리고 갈래 카드처럼 난이도가 정해져 있으면 DC와 성공 가능성.
 * 지금까지는 접근법 이름("힘")에 실제 기술(위협·매력)의 보정을 붙여 보여 줘서, 힘 15 전사에게 "힘 +0"이 보였다.
 */
import { ABILITY_NAMES, SKILLS, type SkillId } from './character/rules';
import { checkModifier, type CharacterSheet } from './character/sheet';
import { COST_MARGIN, DC_TIERS, type DcTier } from './dice/dice';
import { withDcMod } from './difficulty';

export interface CheckInfo {
  /** 예: "위협(매력)" */
  label: string;
  mod: number;
  proficient: boolean;
  dc?: number;
  /** 쉬움 · 보통 · 어려움 · 매우 어려움 */
  difficulty?: string;
  /** 깔끔한 성공 확률 (%) */
  success?: number;
  /** 실패하지 않을 확률 (대가 있는 성공 포함, %) */
  notFail?: number;
}

export function difficultyWord(dc: number): string {
  return dc <= 10 ? '쉬움' : dc <= 15 ? '보통' : dc <= 20 ? '어려움' : '매우 어려움';
}

/** d20 + mod ≥ target 일 확률 (1은 언제나 실패, 20은 언제나 성공) */
const chance = (mod: number, target: number) => Math.round(Math.min(19, Math.max(1, 21 - (target - mod))) * 5);

export function checkInfo(sheet: CharacterSheet, skill: string, dcTier?: string, dcMod?: number): CheckInfo | undefined {
  if (!(skill in SKILLS)) return undefined;
  const def = SKILLS[skill as SkillId];
  const mod = checkModifier(sheet, { kind: 'skill', skill: skill as SkillId }).total;
  const out: CheckInfo = { label: `${def.name}(${ABILITY_NAMES[def.ability]})`, mod, proficient: sheet.skillProficiencies.includes(skill as SkillId) };
  if (dcTier && dcTier in DC_TIERS) {
    const dc = withDcMod(DC_TIERS[dcTier as DcTier], dcMod);
    Object.assign(out, { dc, difficulty: difficultyWord(dc), success: chance(mod, dc), notFail: chance(mod, dc - COST_MARGIN) });
  }
  return out;
}
