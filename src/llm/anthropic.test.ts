import { describe, expect, it, vi } from 'vitest';

/** v0.102: 스키마가 커서 구조화 출력이 거절되면(400) 스키마를 프롬프트로 보내 JSON을 받는다 */
const calls: { format: boolean; system: string }[] = [];
vi.mock('@anthropic-ai/sdk', () => {
  class BadRequestError extends Error { status = 400; }
  class Anthropic {
    static BadRequestError = BadRequestError;
    beta = { messages: { stream: (body: { system: string; output_config: { format?: unknown } }) => ({ finalMessage: () => this.create(body) }) } };
    create = async (body: { system: string; output_config: { format?: unknown } }) => {
      calls.push({ format: !!body.output_config.format, system: body.system });
      if (body.output_config.format && body.system.includes('큰 스키마')) throw new BadRequestError('400 {"type":"error","error":{"type":"invalid_request_error","message":"The compiled grammar is too large, which would cause performance issues."}}');
      if (body.system.includes('다른 오류')) throw new BadRequestError('400 max_tokens: too large');
      return { id: 'm', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: body.output_config.format ? '{"a":1}' : '```json\n{"a":2}\n```' }] };
    };
  }
  return { default: Anthropic };
});

describe('Claude: 큰 스키마', () => {
  it('거절되면 스키마를 프롬프트로 보내 다시 받고, 그 스키마는 다음부터 바로 그렇게 보낸다', async () => {
    const { createAnthropicClient } = await import('./anthropic');
    const llm = createAnthropicClient({ provider: 'anthropic', apiKey: 'k', model: 'claude-sonnet-5-5' });
    const big = { type: 'object' }, small = { type: 'object' };
    expect(await llm.json({ system: '큰 스키마', user: 'u', maxTokens: 100 }, big)).toEqual({ a: 2 });
    expect(calls.map((c) => c.format)).toEqual([true, false]);
    expect(calls[1]!.system).toContain('JSON 스키마에 맞는 JSON 객체 하나만');
    expect(await llm.json({ system: '큰 스키마', user: 'u', maxTokens: 100 }, big)).toEqual({ a: 2 });
    expect(calls.map((c) => c.format)).toEqual([true, false, false]); // 기억한다
    expect(await llm.json({ system: '작은 것', user: 'u', maxTokens: 100 }, small)).toEqual({ a: 1 });
    expect(calls.at(-1)!.format).toBe(true); // 다른 스키마는 그대로 구조화 출력
  });
  it('다른 400은 그대로 알린다', async () => {
    const { createAnthropicClient } = await import('./anthropic');
    const llm = createAnthropicClient({ provider: 'anthropic', apiKey: 'k', model: 'claude-sonnet-5-5' });
    await expect(llm.json({ system: '다른 오류', user: 'u', maxTokens: 100 }, { type: 'object' })).rejects.toThrow('max_tokens');
  });
});

/** v0.169: 플레이 서술(스트리밍)은 글 전에 오래 생각하지 않게 — 모델마다 받는 설정으로 */
describe('Claude: 서술 스트리밍의 생각 설정', () => {
  it('끌 수 있는 모델은 끄고, Sonnet 5.5는 between_tools, 끌 수 없는 모델은 노력 low, 옛 모델·모르는 이름은 보내지 않는다', async () => {
    const { narrationThinking } = await import('./anthropic');
    for (const m of ['claude-haiku-5-5', 'claude-opus-5', 'claude-sonnet-5', 'claude-opus-4-8', 'claude-opus-4-7', 'us.anthropic.claude-haiku-5-5']) expect(narrationThinking(m), m).toEqual({ thinking: { type: 'disabled' } });
    expect(narrationThinking('claude-sonnet-5-5')).toEqual({ thinking: { type: 'between_tools' } });
    for (const m of ['claude-opus-5-5', 'claude-fable-5-2', 'claude-mythos-5-1']) expect(narrationThinking(m), m).toEqual({ output_config: { effort: 'low' } });
    for (const m of ['claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-3-5-sonnet-latest', 'my-model']) expect(narrationThinking(m), m).toEqual({});
  });
  it('요청이 노력을 정했으면 생각을 켜 둔 채 그 노력으로', async () => {
    const { narrationThinking } = await import('./anthropic');
    expect(narrationThinking('claude-haiku-5-5', 'high')).toEqual({ output_config: { effort: 'high' } });
    expect(narrationThinking('claude-haiku-5-5', 'minimal')).toEqual({ thinking: { type: 'disabled' } });
    expect(narrationThinking('claude-haiku-4-5', 'high')).toEqual({});
  });
});
