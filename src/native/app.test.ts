import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }));
vi.mock('@capacitor/app', () => ({ App: {} }));
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Filesystem: {} }));
vi.mock('@capacitor/share', () => ({ Share: {} }));

const { busyController, safeFileName } = await import('./app');
const { holdAwake, setBusyHooks } = await import('../llm/visibility');

afterEach(() => { vi.useRealTimers(); setBusyHooks(null); });

describe('안드로이드 앱 — AI 작업 동안 포그라운드 서비스', () => {
  it('첫 호출에서 켜고, 연이은 호출 사이의 짧은 틈에는 끄지 않는다', async () => {
    vi.useFakeTimers();
    const start = vi.fn(async (_o: { text?: string }) => ({ running: true })), stop = vi.fn(async (_o: { doneText?: string }) => ({ running: false }));
    const ctl = busyController({ start, stop }, 1000);
    setBusyHooks(ctl);
    await holdAwake(async () => 1);
    await vi.advanceTimersByTimeAsync(500);
    await holdAwake(async () => 2); // 틈 안에 다음 호출
    await vi.advanceTimersByTimeAsync(900);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(stop.mock.calls[0]![0]).toMatchObject({ doneText: expect.stringContaining('끝났습니다') });
    expect(ctl.running).toBe(false);
  });

  it('동시에 여러 호출이 돌면 모두 끝난 뒤에만 끈다, 실패해도 끈다', async () => {
    vi.useFakeTimers();
    const start = vi.fn(async (_o: { text?: string }) => ({ running: true })), stop = vi.fn(async (_o: { doneText?: string }) => ({ running: false }));
    setBusyHooks(busyController({ start, stop }, 100));
    let release!: () => void;
    const slow = holdAwake(() => new Promise<void>((r) => { release = r; }));
    await holdAwake(async () => { throw new Error('x'); }).catch(() => {});
    await vi.advanceTimersByTimeAsync(500);
    expect(stop).not.toHaveBeenCalled();
    release(); await slow;
    await vi.advanceTimersByTimeAsync(150);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('파일 이름에서 쓸 수 없는 글자를 뺀다', () => {
    expect(safeFileName('a/b:c?.wpk')).toBe('a_b_c_.wpk');
    expect(safeFileName('  ')).toBe('worldforge-file');
  });
});
