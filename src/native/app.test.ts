import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }));
vi.mock('@capacitor/app', () => ({ App: {} }));
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Filesystem: {} }));
vi.mock('@capacitor/share', () => ({ Share: {} }));

const { busyController, noticeContent, safeFileName } = await import('./app');
const { holdAwake, setBusyHooks } = await import('../llm/visibility');
const { progressSlot, setProgressSink } = await import('../llm/progress');

type O = { title?: string; text?: string; pct?: number; start?: number; doneText?: string };
const fakePlugin = () => ({
  start: vi.fn(async (_o: O) => ({ running: true })),
  update: vi.fn(async (_o: O) => ({ running: true })),
  stop: vi.fn(async (_o: O) => ({ running: false })),
});

afterEach(() => { vi.useRealTimers(); setBusyHooks(null); setProgressSink(null); });

describe('안드로이드 앱 — AI 작업 동안 포그라운드 서비스', () => {
  it('첫 호출에서 켜고, 연이은 호출 사이의 짧은 틈에는 끄지 않는다', async () => {
    vi.useFakeTimers();
    const pl = fakePlugin();
    const ctl = busyController(pl, 1000);
    setBusyHooks(ctl);
    await holdAwake(async () => 1);
    await vi.advanceTimersByTimeAsync(500);
    await holdAwake(async () => 2); // 틈 안에 다음 호출
    await vi.advanceTimersByTimeAsync(900);
    expect(pl.start).toHaveBeenCalledTimes(1);
    expect(pl.stop).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(pl.stop).toHaveBeenCalledTimes(1);
    expect(pl.stop.mock.calls[0]![0]).toMatchObject({ doneText: expect.stringContaining('끝났') });
    expect(ctl.running).toBe(false);
  });

  it('동시에 여러 호출이 돌면 모두 끝난 뒤에만 끈다, 실패해도 끈다', async () => {
    vi.useFakeTimers();
    const pl = fakePlugin();
    setBusyHooks(busyController(pl, 100));
    let release!: () => void;
    const slow = holdAwake(() => new Promise<void>((r) => { release = r; }));
    await holdAwake(async () => { throw new Error('x'); }).catch(() => {});
    await vi.advanceTimersByTimeAsync(500);
    expect(pl.stop).not.toHaveBeenCalled();
    release(); await slow;
    await vi.advanceTimersByTimeAsync(150);
    expect(pl.start).toHaveBeenCalledTimes(1);
    expect(pl.stop).toHaveBeenCalledTimes(1);
  });
});

describe('안드로이드 앱 — 알림의 진행률', () => {
  it('진행 표시가 있는 동안은 AI 호출 사이(이미지 저장 등)에도 켜 두고, 1초에 한 번만 알림을 고친다', async () => {
    vi.useFakeTimers();
    const pl = fakePlugin();
    const ctl = busyController(pl, 100, 1000);
    setProgressSink((p) => ctl.progress(p));
    const slot = progressSlot();
    slot.report({ title: '카드로 세계관 만들기', stage: '인물 찾는 중…', pct: 10, start: 1 });
    expect(pl.start).toHaveBeenCalledTimes(1);
    expect(pl.start.mock.calls[0]![0]).toMatchObject({ title: '카드로 세계관 만들기', text: '10% · 인물 찾는 중…', pct: 10, start: 1 });
    for (let i = 11; i <= 15; i++) { slot.report({ title: '카드로 세계관 만들기', stage: '인물 찾는 중…', pct: i, start: 1 }); await vi.advanceTimersByTimeAsync(100); }
    await vi.advanceTimersByTimeAsync(1000);
    expect(pl.update).toHaveBeenCalledTimes(1);
    expect(pl.update.mock.calls[0]![0]).toMatchObject({ pct: 15 }); // 가장 최근 값
    await vi.advanceTimersByTimeAsync(5000);
    expect(pl.stop).not.toHaveBeenCalled(); // 호출이 없어도 진행 중이면 켜 둔다
    slot.clear();
    await vi.advanceTimersByTimeAsync(150);
    expect(pl.stop).toHaveBeenCalledTimes(1);
    expect(pl.stop.mock.calls[0]![0].doneText).toContain('카드로 세계관 만들기');
  });

  it('여러 진행 표시 중 가장 최근에 알린 것을 보여 주고, 하나가 끝나면 남은 것으로', () => {
    const seen: (string | null)[] = [];
    setProgressSink((p) => seen.push(p ? `${p.title} ${p.pct}` : null));
    const a = progressSlot(), b = progressSlot();
    a.report({ title: 'A', stage: 's', pct: 1, start: 0 });
    b.report({ title: 'B', stage: 's', pct: 2, start: 0 });
    a.report({ title: 'A', stage: 's', pct: 1, start: 0 }); // 같은 값은 알리지 않는다
    b.clear();
    a.clear();
    expect(seen).toEqual(['A 1', 'B 2', 'A 1', null]);
  });

  it('알림 글: 진행률을 모르면 단계만, 진행 표시가 없으면 기본 문구', () => {
    expect(noticeContent({ title: 'T', stage: '정리 중', pct: -1, start: 5 })).toMatchObject({ text: '정리 중', pct: -1 });
    expect(noticeContent(null)).toMatchObject({ pct: -1, text: expect.stringContaining('뒤에서도') });
  });

  it('파일 이름에서 쓸 수 없는 글자를 뺀다', () => {
    expect(safeFileName('a/b:c?.wpk')).toBe('a_b_c_.wpk');
    expect(safeFileName('  ')).toBe('worldforge-file');
  });
});
