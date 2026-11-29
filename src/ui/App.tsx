import { Lightbox } from './Lightbox';
import { DebugPanel, DebugToggle, useDebugOn } from './DebugPanel';
import { useEffect, useRef, useState } from 'react';
import { setUsageScope, type UsageArea } from '../llm/usage';
import type { LlmSettings } from '../llm/types';
import { loadSettings } from '../storage/settings';
import { PlayScreen } from './PlayScreen';
import { SaveList } from './SaveList';
import { SettingsPanel } from './SettingsPanel';
import { QualityPanel } from './QualityPanel';
import { UsagePanel } from './UsagePanel';
import { StoragePanel } from './StoragePanel';
import { WorldEditor } from './WorldEditor';
import { WorldGenPanel } from './WorldGenPanel';
import { WorldWizard } from './WorldWizard';
import { DraftBanner } from './DraftBanner';
import { mayLeave } from './leaveGuard';
import { CardWorldPanel } from './CardWorldPanel';
import { InstallButton } from './InstallButton';
import { UserArtManager } from './UserArtManager';
import type { WorldPackage } from '../engine/schema';
import { blankWorld } from '../storage/packages';

const BUILD_LABEL = __BUILD_TARGET__ === 'single' ? '로컬 단일 파일' : __BUILD_TARGET__ === 'app' ? '안드로이드 앱' : '웹';

type View = { name: 'saves' } | { name: 'settings' } | { name: 'play'; saveId: string } | { name: 'editor'; world: WorldPackage | null; notes?: string[]; card?: File; saved?: boolean; library?: boolean; tab?: 'flow'; draftKey?: string; restored?: boolean; origin?: WorldPackage } | { name: 'worldgen' } | { name: 'wizard' } | { name: 'cardworld'; file: File; extras?: File[] } | { name: 'userart' } | { name: 'usage' } | { name: 'storage' };

export function App() {
  const [settings, setSettings] = useState<LlmSettings | null>(loadSettings);
  // AI 설정이 없어도 홈으로 (v0.116): 갈래 카드가 있는 세계는 AI 없이 체험할 수 있다
  const [view, setView0] = useState<View>({ name: 'saves' });
  // 뒤로 가기 (v0.126): 홈이 아닌 화면에서는 기록을 하나 쌓아, 브라우저·휴대폰의 뒤로 가기가 앱을 떠나지 않고 홈으로 오게 한다
  const viewRef = useRef(view);
  viewRef.current = view;
  const skipPop = useRef(false);
  const setView = (v: View) => {
    // 앱 안의 버튼으로 홈에 오면 쌓아 둔 기록을 걷어 낸다 (다음 뒤로 가기가 헛돌지 않게)
    if (v.name === 'saves' && viewRef.current.name !== 'saves' && history.state?.wf === 'in') { skipPop.current = true; history.back(); }
    setView0(v);
  };
  useEffect(() => {
    if (view.name !== 'saves' && history.state?.wf !== 'in') history.pushState({ wf: 'in' }, '');
  }, [view]);
  useEffect(() => {
    const onPop = () => {
      if (skipPop.current) { skipPop.current = false; return; }
      if (viewRef.current.name === 'saves') return;
      if (!mayLeave()) { history.pushState({ wf: 'in' }, ''); return; }
      setView0({ name: 'saves' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const debug = useDebugOn();
  const [showDebug, setShowDebug] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // 메뉴 밖을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.topbar-menu, .topbar-menu-btn')) setMenuOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [menuOpen]);
  // AI 사용량: 지금 어느 화면에서 쓰는지 (플레이·편집 화면은 세계관까지 다시 정한다)
  useEffect(() => {
    const area: Record<string, UsageArea> = { play: 'play', editor: 'editor', worldgen: 'worldgen', wizard: 'worldgen', cardworld: 'card', settings: 'settings' };
    setUsageScope({ area: area[view.name] ?? 'other', ...(view.name === 'cardworld' ? { worldName: view.file.name } : {}) });
  }, [view]);

  return (
    <div className="app">
      <header className="topbar">
        <span className="topbar-brand">
          <button className="brand" onClick={() => setView({ name: 'saves' })}>WORLDFORGE</button>
          <span className="muted small nowrap topbar-ver" title={BUILD_LABEL}><span className="wide-only">{BUILD_LABEL} · </span>v{__APP_VERSION__}</span>
        </span>
        <span className="spacer" />
        {/* PC: 자주 쓰는 도구만 한 줄에, 나머지는 ☰ 메뉴 · 모바일: 모두 ☰ 메뉴 (v0.83.3) */}
        <nav className="topbar-tools" aria-label="도구">
          <button onClick={() => setView({ name: 'usage' })} title="AI 사용량" aria-label="AI 사용량">📊<span className="tool-label"> 사용량</span></button>
          <button onClick={() => setView({ name: 'storage' })} title="저장소 관리" aria-label="저장소 관리">💾<span className="tool-label"> 저장소</span></button>
        </nav>
        <button className="topbar-settings" onClick={() => setView({ name: 'settings' })} title="AI 설정" aria-label="AI 설정">⚙<span className="wide-only"> AI 설정</span></button>
        <button className="topbar-menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-label="메뉴" title="메뉴">☰</button>
        {/* 늘 그려 둔다 (앱 설치 버튼이 브라우저 알림을 놓치지 않게) — 열림은 CSS로 */}
        <nav className={`topbar-menu${menuOpen ? ' open' : ''}`} aria-label="더 보기" aria-hidden={!menuOpen} onClick={() => setMenuOpen(false)}>
            <button className="mobile-only" onClick={() => setView({ name: 'usage' })} aria-label="AI 사용량">📊 사용량</button>
            <button className="mobile-only" onClick={() => setView({ name: 'storage' })} aria-label="저장소 관리">💾 저장소</button>
            {debug && view.name !== 'play' && <button onClick={() => setShowDebug(true)} title="디버그 기록: 세계 만들기 등 모든 AI 호출" aria-label="디버그 기록">🐞 디버그</button>}
            {__BUILD_TARGET__ === 'web' && <a href="./worldforge-offline.html" download title="오프라인 HTML 받기">⤓ 오프라인 HTML</a>}
            {__BUILD_TARGET__ !== 'app' && <a href="https://github.com/soulfactorx/WORLDFORGE/releases/latest" target="_blank" rel="noreferrer" title="안드로이드 앱(APK) 받기 — 앱이 뒤에 있어도 AI 작업을 이어 갑니다">🤖 안드로이드 앱</a>}
            <InstallButton />
            <a href="https://github.com/soulfactorx/WORLDFORGE" target="_blank" rel="noreferrer" title="GPL-3.0-or-later — 소스 코드">⌥ 소스 (GPL)</a>
            <span className="topbar-menu-ver muted small">WORLDFORGE {BUILD_LABEL} v{__APP_VERSION__}</span>
        </nav>
      </header>
      <main>
        {view.name === 'settings' && (
          <>
            <SettingsPanel initial={settings} onSaved={(s) => { setSettings(s); setView({ name: 'saves' }); }} />
            <QualityPanel settings={settings} />
            <section className="panel"><h2>디버그</h2><DebugToggle /><p className="small muted">켜면 플레이 화면의 <b>🐞 디버그</b>에서 턴마다 AI에게 보낸 프롬프트·파라미터·실제 요청 본문·응답 원문, 엔진이 만든 이벤트·거부한 제안·상태 변화, 현재 상태·세계 데이터·이벤트 로그 전체를 볼 수 있습니다. 세계 만들기 같은 플레이 밖 AI 호출은 위쪽 🐞 버튼에서 봅니다.</p></section>
          </>
        )}
        {view.name === 'saves' && <DraftBanner onEditor={(d) => setView({ name: 'editor', world: d.world, ...(d.notes ? { notes: d.notes } : {}), draftKey: d.id, restored: true, ...(d.origin ? { origin: d.origin } : {}) })} onWizard={() => setView({ name: 'wizard' })} />}
        {view.name === 'saves' && <SaveList noAi={!settings} onConnect={() => setView({ name: 'settings' })} onOpen={(saveId) => setView({ name: 'play', saveId })} onEdit={(world, library, tab) => setView({ name: 'editor', world, ...(library ? { library: true } : {}), ...(tab ? { tab } : {}) })} onGenerate={() => setView({ name: 'worldgen' })} onWizard={() => setView({ name: 'wizard' })} onUserArt={() => setView({ name: 'userart' })}
          onCard={(file, extras) => setView({ name: 'cardworld', file, ...(extras?.length ? { extras } : {}) })} />}
        {view.name === 'storage' && <StoragePanel onClose={() => setView({ name: 'saves' })} />}
        {view.name === 'usage' && <UsagePanel onClose={() => setView({ name: 'saves' })} />}
        {view.name === 'userart' && <UserArtManager onClose={() => setView({ name: 'saves' })} />}
        {view.name === 'cardworld' && <CardWorldPanel file={view.file} {...(view.extras ? { extraFiles: view.extras } : {})} settings={settings} onCancel={() => setView({ name: 'saves' })}
          onDone={(world, notes) => setView({ name: 'editor', world, notes, saved: true })}
          onCharactersOnly={(card) => setView({ name: 'editor', world: { ...blankWorld(), manifest: { ...blankWorld().manifest, id: `card.${Date.now().toString(36)}` } }, card })} />}
        {view.name === 'editor' && <WorldEditor key={view.draftKey ?? view.world?.manifest.id ?? 'new'} initial={view.world} draftNotes={view.notes} alreadySaved={view.saved} draftKey={view.draftKey} restored={view.restored} origin={view.origin} initialCard={view.card} openLibrary={view.library} {...(view.tab ? { initialTab: view.tab } : {})} settings={settings} onDone={() => setView({ name: 'saves' })} />}
        {view.name === 'wizard' && <WorldWizard settings={settings} onCancel={() => setView({ name: 'saves' })} onDone={(world, notes) => setView({ name: 'editor', world, notes })} />}
        {view.name === 'worldgen' && <WorldGenPanel settings={settings} onCancel={() => setView({ name: 'saves' })} onDraft={(world, notes) => setView({ name: 'editor', world, notes })} />}
        {view.name === 'play' && (
          <PlayScreen saveId={view.saveId} settings={settings} onExit={() => setView({ name: 'saves' })} onConnect={() => setView({ name: 'settings' })} />
        )}
      </main>
      {showDebug && <DebugPanel onClose={() => setShowDebug(false)} />}
      <Lightbox />
    </div>
  );
}
