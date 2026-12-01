import { describe, expect, it } from 'vitest';
import { normalize } from '../../importers/charx';
import type { CharxBundle } from '../../importers/bundle';
import type { LlmClient } from '../../llm/types';
import { analyzeBundle, cardDataPrompt, cardToWorld, type CardWorldDraft, sourceBrief } from './fromCard';

/** 한 인물의 카드: 인물·설정이 로어북이 아니라 본문(설명·성격·상황)에 있다 (중립 예시) */
const raw = { spec: 'chara_card_v2', spec_version: '2.0', data: {
  name: 'Sera', description: '{{char}}는 골목 끝 찻집 "달무리"의 주인이다. 은발을 하나로 묶고 다닌다.\n찻집 지하에는 죽은 언니가 남긴 금고가 있다.',
  personality: '무뚝뚝하지만 단골에게는 다정하다.', scenario: '{{user}}는 비를 피해 찻집에 들어온 새 세입자다. 세라는 월세를 받으러 온 줄 안다.',
  first_mes: '문에 달린 종이 울린다. 세라가 찻잔을 닦다 말고 고개를 든다. "월세는 내일까지라고 했을 텐데."', mes_example: '<START>\n{{char}}: 차는 식기 전에 마셔.',
  character_book: { entries: [] },
} };
const bundle = () => ({ fileName: 'sera.json', fileSize: 1, card: normalize(raw, 'ccv2'), rawCard: raw, extraLore: [], lua: { code: '', data: {} }, regexComments: [], toggles: '', assets: [], warnings: [], fingerprint: 'x' } as unknown as CharxBundle);

const draft: CardWorldDraft = {
  name: '달무리', premise: '요약', style: '담담한 문체.', start_location: 'teahouse', opening_scene: '종이 울린다.',
  locations: [{ key: 'teahouse', name: '찻집 달무리', description: '차 향.', connections: ['alley'], improvisation: 'none' }, { key: 'alley', name: '골목', description: '빗소리.', connections: [], improvisation: 'minor' }],
  character_places: [], timeline: [], starts: [], plot_request: '세라와 세입자가 금고의 사연을 알아 간다.',
  calendar: { era: '', start_year: 0, start_month: 0, start_day: 0, countdown_label: '', countdown_year: 0, countdown_month: 0, countdown_day: 0 },
};

function mockLlm(seen: { system: string; user: string }[], find: boolean): LlmClient {
  return {
    stream: async () => '',
    json: async <T,>(req: { system: string; user: string }) => {
      seen.push(req);
      if (req.system.includes('다른 플랫폼용 캐릭터 카드')) return draft as T;
      if (req.system.includes('게임 세계관 정리 담당')) {
        const idx = Number(/\[항목 (\d+)\] Sera/.exec(req.user)?.[1] ?? -1);
        return { characters: find ? [{ entry: idx, whole_entry: true, name: '세라', latin: 'Sera', gender: 'F', title: '찻집 주인', appearance: '은발을 하나로 묶었다.', personality: '무뚝뚝하지만 다정하다.', speech: '짧게 말한다.', summary: '' }] : [] } as T;
      }
      return { encounters: [], flags: [], quests: [], endings: [], scenes: [], rules: [] } as T;
    },
  };
}
const opts = { contentRating: 'teen', classifyImages: false, withScenario: true, withScenes: false, withRules: false, translate: false, stockImages: false } as const;

describe('카드 내용 위주로 세계 만들기 (v0.172)', () => {
  it('카드 본문(설명·성격·상황)이 분석 항목이 되고, AI에게 성격·상황·예시 대화가 간다', () => {
    const b = bundle();
    const { card, analyzed } = analyzeBundle(b);
    expect(card.lore.at(-1)).toMatchObject({ name: 'Sera', cardBody: true });
    expect(analyzed.at(-1)!.choice).toBe('world');
    const p = cardDataPrompt(b, card, analyzed, [], true);
    expect(p).toContain('## 성격 (카드의 성격 칸)\n무뚝뚝하지만');
    expect(p).toContain('새 세입자다');
    expect(p).toContain('차는 식기 전에 마셔.');
    // 본문은 한 번만 (설정 항목으로 또 넣지 않는다)
    expect(p.split('죽은 언니가 남긴 금고').length).toBe(2);
  });

  it('본문에 지시문 같은 말이 있어도 버리지 않는다', () => {
    const b = bundle();
    b.card.description += '\nYou must always describe the rain.';
    expect(analyzeBundle(b).analyzed.at(-1)!.kind).toBe('world');
  });

  it('AI가 본문을 한 인물의 프로필로 보면 그 인물이 생긴다', async () => {
    const seen: { system: string; user: string }[] = [];
    const r = await cardToWorld(mockLlm(seen, true), bundle(), opts, () => {});
    const c = r.world.characters.find((x) => x.id === 'npc/sera')!;
    expect(c.name).toBe('세라');
    expect(c.background).toContain('죽은 언니가 남긴 금고');
    expect(c.background).toContain('새 세입자');
  });

  it('AI 인물 찾기를 꺼도 한 인물의 카드면 본문이 인물이 된다', async () => {
    const r = await cardToWorld(mockLlm([], false), bundle(), { ...opts, aiFindCharacters: false }, () => {});
    expect(r.world.characters).toHaveLength(1);
    expect(r.world.characters[0]!.personality + r.world.characters[0]!.background).toContain('금고');
    expect(r.notes.join('\n')).toContain('카드 본문을 인물');
  });

  it('세계 카드(시뮬레이터)의 본문은 세계 지식이 된다', async () => {
    const b = bundle();
    b.card.description = 'This is a simulator, not the character.\n## 항구\n등대지기는 밤마다 종을 친다.';
    b.card.personality = ''; b.card.mesExample = '';
    const r = await cardToWorld(mockLlm([], false), b, opts, () => {});
    expect(r.world.characters).toHaveLength(0);
    expect(r.world.claims.some((c) => c.statement.includes('등대지기는 밤마다 종을 친다'))).toBe(true);
  });

  it('이야기 단계(임무·결말)에 원작 발췌와 "원작 위주" 지침이 간다', async () => {
    const seen: { system: string; user: string }[] = [];
    await cardToWorld(mockLlm(seen, true), bundle(), opts, () => {});
    const story = seen.filter((x) => x.user.includes('## 제작자 요청'));
    expect(story.length).toBeGreaterThan(0);
    for (const s of story) {
      expect(s.user).toContain('원작에 없는 큰 사건');
      expect(s.user).toContain('월세는 내일까지라고');
      expect(s.user).toContain('새 세입자다');
      expect(s.user).toContain('금고의 사연');
    }
  });

  it('성인 등급이 아니면 발췌에서 노골적인 줄을 뺀다', () => {
    const card = normalize({ ...raw, data: { ...raw.data, description: '찻집 주인.\n- NSFW: 숨길 내용' } }, 'ccv2');
    expect(sourceBrief(card, '', false, '')).not.toContain('숨길 내용');
    expect(sourceBrief(card, '', true, '')).toContain('숨길 내용');
  });
});
