import { describe, expect, it } from 'vitest';
import { fixJosa, josa } from './josa';

describe('조사 (v0.173)', () => {
  it('끝의 닫는 괄호·따옴표를 건너뛰고 판단한다', () => {
    expect(josa('모험가 길드 「부러진 투구」', '으로/로')).toBe('모험가 길드 「부러진 투구」로');
    expect(josa('「마수의 숲」', '으로/로')).toBe('「마수의 숲」으로');
    expect(josa('"은빛 교역로"', '으로/로')).toBe('"은빛 교역로"로');
    expect(josa('「고드릭」', '과/와')).toBe('「고드릭」과');
  });
  it('한글 이름', () => {
    expect(josa('은빛 교역로', '으로/로')).toBe('은빛 교역로로');
    expect(josa('마수의 숲', '으로/로')).toBe('마수의 숲으로');
    expect(josa('고드릭', '과/와')).toBe('고드릭과');
    expect(josa('리라 실바넬', '과/와')).toBe('리라 실바넬과');
    expect(josa('낯선 남자', '과/와')).toBe('낯선 남자와');
    expect(josa('루미나 왕국·바르가스 제국', '은/는')).toBe('루미나 왕국·바르가스 제국은');
  });
  it('숫자와 영문', () => {
    expect(josa('3', '으로/로')).toBe('3으로');
    expect(josa('7', '으로/로')).toBe('7로');
    expect(josa('2', '이/가')).toBe('2가');
    expect(josa('10', '이/가')).toBe('10이');
    expect(josa('Hedwig', '이/가')).toBe('Hedwig이');
    expect(josa('Lyra', '이/가')).toBe('Lyra가');
    expect(josa('???', '이/가')).toBe('???이(가)');
  });
  it('고정 표기를 앞 글자에 맞게 고른다', () => {
    expect(fixJosa('「부러진 투구」으로(로) 향한다')).toBe('「부러진 투구」로 향한다');
    expect(fixJosa('마수의 숲(으)로 · 고드릭와(과) · 테오와(과) · 제국은(는) · 검을(를)')).toBe('마수의 숲으로 · 고드릭과 · 테오와 · 제국은 · 검을');
    expect(fixJosa('(으)로 시작')).toBe('(으)로 시작');
  });
});
