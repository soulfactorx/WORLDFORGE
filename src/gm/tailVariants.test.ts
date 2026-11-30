import { describe, expect, it } from 'vitest';
import { splitTail, tailFilter, TAIL_MARK } from './guide';

/** v0.171: AI가 꼬리 표시를 빠뜨리거나 다르게 써도 JSON이 서술에 보이지 않고 선택지를 읽는다 */
const json = JSON.stringify({ summary: '상황', suggestion: '', check: { approach: '', dc: 'medium' }, choices: [{ hook: '문', text: '문을 두드린다', skill: '', kind: 'advance' }] });
const story = '바람이 멎었다.\n\n문지기가 창을 고쳐 쥐며 묻는다. "누구냐?"';

const cases: [string, string][] = [
  ['정확한 표시', `${story}\n\n${TAIL_MARK}\n${json}`],
  ['띄어 쓴 표시', `${story}\n\n<< 선택지 >>\n${json}`],
  ['굵게 쓴 표시', `${story}\n\n**<<선택지>>**\n${json}`],
  ['다른 괄호', `${story}\n\n《선택지》\n${json}`],
  ['홑화살괄호', `${story}\n\n<선택지>\n${json}`],
  ['표시 없이 코드 블록', `${story}\n\n\`\`\`json\n${json}\n\`\`\``],
  ['표시 없이 JSON', `${story}\n\n${json}`],
  ['표시 없이 줄바꿈한 JSON', `${story}\n\n{\n  "check": {"approach": "", "dc": "medium"},\n  "summary": "상황", "suggestion": "", "choices": [{"text": "문을 두드린다", "skill": "", "kind": "advance"}]\n}`],
  ['코드 블록 안의 표시', `${story}\n\n\`\`\`\n${TAIL_MARK}\n${json}\n\`\`\``],
];

describe('선택지 꼬리 표시가 어긋나도 (v0.171)', () => {
  it.each(cases)('%s: 서술에 JSON이 없고 선택지를 읽는다', (_name, text) => {
    const { narration, tail, report } = splitTail(text);
    expect(narration).toBe(story);
    expect(tail?.choices[0]?.text).toBe('문을 두드린다');
    expect(report.status).not.toBe('failed');
  });

  it.each(cases)('%s: 흘러나오는 동안에도 화면에 JSON이 보이지 않는다', (_name, text) => {
    for (const size of [1, 3, 7, 40]) {
      let shown = '';
      const f = tailFilter((d) => { shown += d; });
      for (let i = 0; i < text.length; i += size) f(text.slice(i, i + size));
      expect(shown, `조각 ${size}`).not.toMatch(/[{}]|선택지|```/);
      expect(shown.trim(), `조각 ${size}`).toBe(story);
    }
  });

  it('꼬리가 아예 없으면 서술 그대로 (선택지 없음)', () => {
    expect(splitTail(story)).toEqual({ narration: story, tail: null, report: { status: 'none' } });
    let shown = '';
    const f = tailFilter((d) => { shown += d; });
    for (const ch of story) f(ch);
    expect(shown).toBe(story);
  });

  it('표시가 달랐으면 디버그에 그 사실을 남긴다', () => {
    expect(splitTail(cases[6]![1]).report.error).toContain('표시가 없거나 달라');
    expect(splitTail(cases[0]![1]).report).toEqual({ status: 'ok' });
  });

  it('대사·그림 표시 줄은 붙잡혔다가 다음 줄에서 풀린다', () => {
    const text = '[[배경 숲]]\n"<누구>냐고 물었다."\n그는 웃었다.';
    let shown = '';
    const f = tailFilter((d) => { shown += d; });
    for (const ch of text) f(ch);
    expect(shown).toBe('[[배경 숲]]\n"<누구>냐고 물었다."\n그는 웃었다.');
    expect(splitTail(text).narration).toBe(text);
  });
});
