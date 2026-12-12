/**
 * 한국어 조사 선택: 마지막 글자의 받침 유무로 이/가, 은/는, 을/를, 과/와, 으로/로를 고른다.
 * v0.173: 끝의 닫는 괄호·따옴표(」』"')]…)는 건너뛰고 그 앞 글자로 판단한다 (「부러진 투구」으로(로) → 「부러진 투구」로).
 * 숫자는 읽는 소리로, 영문은 흔한 발음 규칙으로 판단한다. 그래도 알 수 없으면 "이(가)" 형태로 둔다.
 */
type Pair = '이/가' | '은/는' | '을/를' | '과/와' | '으로/로';

/** 판단할 때 건너뛰는 끝 글자 */
const TRAILING = /[\s」』》〉"'”’)\]}>.,!?…~*·]+$/u;

/** 0~9를 읽은 소리의 받침 (0 없음, 8 = ㄹ, 그 밖 = 다른 받침) */
const DIGIT_JONG = [1 /* 영 */, 8 /* 일 */, 0 /* 이 */, 1 /* 삼 */, 0 /* 사 */, 0 /* 오 */, 1 /* 육 */, 8 /* 칠 */, 8 /* 팔 */, 0 /* 구 */];

/** 마지막 소리의 받침: 0 = 없음, 8 = ㄹ, 그 밖의 양수 = 다른 받침, -1 = 알 수 없음 */
export function finalJong(word: string): number {
  const w = word.replace(TRAILING, '');
  if (!w) return -1;
  const ch = w[w.length - 1]!;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28;
  if (/\d/.test(ch)) {
    // 10·100·1000 같은 끝자리 0: 십(ㅂ)·백(ㄱ)·천(ㄴ)·만(ㄴ)
    const zeros = /0+$/.exec(w)?.[0].length ?? 0;
    if (zeros > 0 && zeros < w.replace(/\D/g, '').length) return 1;
    return DIGIT_JONG[Number(ch)]!;
  }
  if (/[a-z]/i.test(ch)) {
    const t = w.toLowerCase();
    if (/(l|le)$/.test(t)) return 8;
    if (/(m|n|ng|ck|k|p|b|t|d|g)$/.test(t) && !/(ght|ed)$/.test(t)) return 1;
    return 0;
  }
  return -1;
}

export function josa(word: string | number | undefined, pair: Pair): string {
  word = String(word ?? '');
  const [withBatchim, without] = pair.split('/') as [string, string];
  const jong = finalJong(word);
  if (jong < 0) return `${word}${withBatchim}(${without})`;
  if (pair === '으로/로') return word + (jong === 0 || jong === 8 ? without : withBatchim); // ㄹ 받침은 "로"
  return word + (jong ? withBatchim : without);
}

/** 고정 문자열 조사 표기 (「(으)로」「와(과)」 등)를 앞 글자에 맞게 고른다 */
const MARKED = /(\(으\)로|으로\(로\)|와\(과\)|과\(와\)|은\(는\)|는\(은\)|이\(가\)|가\(이\)|을\(를\)|를\(을\))/g;
const PAIR_OF: Record<string, Pair> = {
  '(으)로': '으로/로', '으로(로)': '으로/로', '와(과)': '과/와', '과(와)': '과/와', '은(는)': '은/는', '는(은)': '은/는',
  '이(가)': '이/가', '가(이)': '이/가', '을(를)': '을/를', '를(을)': '을/를',
};

export function fixJosa(text: string): string {
  if (!text.includes('(')) return text;
  return text.replace(MARKED, (m, _g, at: number) => {
    const before = text.slice(Math.max(0, at - 40), at);
    if (!before || /\s$/.test(before)) return m;
    const jong = finalJong(before);
    if (jong < 0) return m;
    const pair = PAIR_OF[m]!;
    const [withBatchim, without] = pair.split('/') as [string, string];
    if (pair === '으로/로') return jong === 0 || jong === 8 ? without : withBatchim;
    return jong ? withBatchim : without;
  });
}
