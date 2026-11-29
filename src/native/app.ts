/**
 * 안드로이드 앱에서만 쓰는 것 (v0.166) — 웹·단일 파일 판에는 들어가지 않는다 (main.tsx가 앱 판에서만 불러온다).
 * - AI 작업 중 포그라운드 서비스: 앱이 뒤에 있어도 AI 호출이 끊기지 않는다. 끝났을 때 앱이 뒤에 있으면 알림.
 * - 파일 받기: 웹뷰는 <a download>를 받지 못하므로 파일을 만들어 공유 창(저장·드라이브·메신저)으로 넘긴다.
 * - 뒤로 가기 버튼: 열린 창을 닫고 → 홈으로 → 홈이면 앱을 끄지 않고 뒤로 보낸다 (작업 중인 AI가 끊기지 않게).
 */
import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { setBusyHooks } from '../llm/visibility';

interface KeepAlivePlugin {
  start(o: { text?: string }): Promise<{ running: boolean }>;
  update(o: { text: string }): Promise<{ running: boolean }>;
  stop(o: { doneText?: string }): Promise<{ running: boolean }>;
}
const KeepAlive = registerPlugin<KeepAlivePlugin>('KeepAlive');

/** 연이은 AI 호출 사이의 짧은 틈에는 서비스를 끄지 않는다 */
export const IDLE_GRACE_MS = 5000;

export function busyController(plugin: Pick<KeepAlivePlugin, 'start' | 'stop'>, grace = IDLE_GRACE_MS) {
  let on = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    busy() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (on) return;
      on = true;
      void plugin.start({ text: '앱을 닫지 않으면 뒤에서도 계속합니다' }).catch(() => {});
    },
    idle() {
      if (!on || timer) return;
      timer = setTimeout(() => {
        timer = null; on = false;
        void plugin.stop({ doneText: 'AI 작업이 끝났습니다 — 눌러서 결과 보기' }).catch(() => {});
      }, grace);
    },
    get running() { return on; },
  };
}

// ---------------------------------------------------------------- 파일 받기
const toBase64 = (blob: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ''));
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
export const safeFileName = (name: string) => (name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'worldforge-file').slice(0, 120);

async function saveAndShare(href: string, name: string) {
  try {
    const blob = await (await fetch(href)).blob();
    const path = `exports/${safeFileName(name)}`;
    const { uri } = await Filesystem.writeFile({ path, data: await toBase64(blob), directory: Directory.Cache, recursive: true });
    await Share.share({ title: name, files: [uri], dialogTitle: '파일 저장·보내기' });
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return;
    alert(`파일을 내보내지 못했습니다: ${(e as Error)?.message ?? e}`);
  }
}

function interceptDownloads() {
  const handle = (a: HTMLAnchorElement): boolean => {
    if (!a.hasAttribute('download') || !a.href) return false;
    const name = a.getAttribute('download') || decodeURIComponent(a.href.split('/').pop() ?? '') || 'worldforge-file';
    void saveAndShare(a.href, name);
    return true;
  };
  // 문서에 붙이지 않고 .click()만 하는 링크
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { if (!handle(this)) click.call(this); };
  // 화면에 있는 링크를 누른 경우
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[download]') as HTMLAnchorElement | null;
    if (a && handle(a)) e.preventDefault();
  }, true);
}

// ---------------------------------------------------------------- 뒤로 가기
const OVERLAYS = '[role="dialog"], [aria-modal="true"], .lightbox, .menu-pop, .topbar-menu, .flow-panel, .story-flow.wide';
function setupBack() {
  void App.addListener('backButton', () => {
    if (document.querySelector(OVERLAYS)) {
      const target = (document.activeElement as HTMLElement | null) ?? document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      return;
    }
    if (history.state?.wf === 'in') { history.back(); return; }
    // 홈 화면: 앱을 끝내면 진행 중인 AI 작업이 사라지므로 뒤로 보내기만 한다
    void App.minimizeApp();
  });
}

export function setupNativeApp() {
  const ctl = busyController(KeepAlive);
  setBusyHooks(ctl);
  interceptDownloads();
  setupBack();
  document.documentElement.classList.add('native-app');
}
