import { generateGenericSelector, generateSmartPattern } from '@/utils/helpers';
import { browser, storage } from '#imports';
import type { Preset } from '@/utils/types';

let panel: HTMLDivElement | null = null;
let draft: Preset | null = null;
let draftUrl = '';
let draftIcon: number | null | undefined;
let touch = false;
let busy = false;
let hovered: HTMLElement | null = null;
const selected = new Set<HTMLElement>();
const outlines = new Map<HTMLElement, { value: string; priority: string }>();
let status: HTMLElement;
let apply: HTMLButtonElement;

function restoreOutline(element: HTMLElement) {
  const original = outlines.get(element);
  if (!original) return;
  element.style.setProperty('outline', original.value, original.priority);
  outlines.delete(element);
}

function highlight(element: HTMLElement, style: 'solid' | 'dashed') {
  if (!outlines.has(element)) {
    outlines.set(element, {
      value: element.style.getPropertyValue('outline'),
      priority: element.style.getPropertyPriority('outline'),
    });
  }
  element.style.setProperty('outline', `3px ${style} #35a3ee`, 'important');
}

function closePicker() {
  for (const element of outlines.keys()) restoreOutline(element);
  selected.clear();
  hovered = null;
  panel?.remove();
  panel = null;
}

function updateCount() {
  status.textContent = `${selected.size} selected`;
  apply.disabled = selected.size === 0;
}

function createPanel(theme: string) {
  panel = document.createElement('div');
  panel.style.cssText = 'all: initial !important; position: fixed !important; z-index: 2147483647 !important; inset: auto 12px max(12px, env(safe-area-inset-bottom)) !important; pointer-events: none !important;';
  const root = panel.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
      section { --bg:#f4f7fb; --fg:#141b25; --line:#9dafc2; --accent:#006a9f; --on:#fff;
        box-sizing:border-box; pointer-events:auto; margin:auto; max-width:32rem; padding:12px;
        border:1px solid var(--line); border-radius:8px; background:var(--bg); color:var(--fg);
        font:14px/1.45 system-ui,sans-serif; display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
      section[data-theme=dark] { --bg:#141b25; --fg:#edf5fd; --line:#526578; --accent:#6ccaff; --on:#112235; }
      @media (prefers-color-scheme:dark) {
        section[data-theme=system] { --bg:#141b25; --fg:#edf5fd; --line:#526578; --accent:#6ccaff; --on:#112235; }
      }
      div { flex:1 1 11rem; }
      button { min-height:44px; padding:8px 14px; font:inherit; border:1px solid var(--line);
        border-radius:5px; background:var(--bg); color:var(--fg); cursor:pointer; }
      button:last-child { background:var(--accent); color:var(--on); }
      button:disabled { opacity:.5; cursor:default; }
      button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  `;
  const section = document.createElement('section');
  section.setAttribute('aria-label', 'MangaFit panel selection');
  section.dataset.theme = theme;
  const instructions = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = 'MangaFit';
  const hint = document.createElement('span');
  hint.textContent = touch
    ? 'Tap panels to select or deselect them.'
    : 'Click a panel, or hold Ctrl or Command to select several.';
  status = document.createElement('span');
  status.setAttribute('aria-live', 'polite');
  instructions.append(title, document.createElement('br'), hint, document.createElement('br'), status);
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.onclick = () => { if (!busy) closePicker(); };
  apply = document.createElement('button');
  apply.type = 'button';
  apply.textContent = 'Apply';
  section.append(instructions, cancel, apply);
  root.append(style, section);
  apply.onclick = () => { void finishPicking(); };
  updateCount();
  document.body.append(panel);
}

export function initPicker() {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === 'START_PICKING' && !busy) {
      closePicker();
      draft = message.draft ?? null;
      draftIcon = message.icon;
      draftUrl = location.href;
      touch = message.touch === true;
      createPanel(message.theme ?? 'system');
      sendResponse({ status: 'started' });
    } else if (message.action === 'STOP_PICKING' && !busy) {
      closePicker();
      sendResponse({ icon: draftIcon, draft: draftUrl === location.href ? draft : null });
      draft = null;
    }
  });

  document.addEventListener('pointerover', event => {
    if (!panel || busy || touch || event.pointerType !== 'mouse') return;
    if (event.target instanceof HTMLImageElement && !selected.has(event.target)) {
      hovered = event.target;
      highlight(hovered, 'dashed');
    }
  }, true);

  document.addEventListener('pointerout', event => {
    if (hovered && event.target === hovered) {
      if (!selected.has(hovered)) restoreOutline(hovered);
      hovered = null;
    }
  }, true);

  document.addEventListener('keydown', event => {
    if (panel && !busy && event.key === 'Escape') {
      event.preventDefault();
      closePicker();
    }
  }, true);

  document.addEventListener('click', event => {
    const target = event.target;
    if (!panel || busy || !(target instanceof HTMLImageElement)) return;
    event.preventDefault();
    event.stopPropagation();
    const multi = touch || event.ctrlKey || event.metaKey || selected.size > 0;
    if (selected.has(target)) {
      selected.delete(target);
      restoreOutline(target);
    } else {
      selected.add(target);
      highlight(target, 'solid');
    }
    updateCount();
    if (!multi) void finishPicking();
  }, true);
}

async function finishPicking() {
  if (busy || !selected.size) return;
  busy = true;
  apply.disabled = true;
  try {
    const selector = generateGenericSelector([...selected].filter(element => element.isConnected));
    if (!selector) throw new Error('Empty selector');
    document.querySelector(selector);
    if (draft) draft = { ...draft, selector };
    else await saveSelection(selector);
    closePicker();
  } catch {
    status.textContent = 'Could not apply selection. Try again.';
    apply.disabled = false;
  } finally {
    busy = false;
  }
}

function generateUniquePresetName(hostname: string, selector: string, existingPresets: Preset[]): string {
  let suffix = '';
  const lowerSelector = selector.toLowerCase();
  
  if (lowerSelector.includes('thumb')) {
    suffix = ' - Thumbnails';
  } else if (lowerSelector.includes('img') || lowerSelector.includes('image') || lowerSelector.includes('comic')) {
    suffix = ' - Images';
  } else {
    const cleanSel = selector.split(/[ >.#:]/).filter(Boolean).pop();
    if (cleanSel) {
      suffix = ` - ${cleanSel.charAt(0).toUpperCase() + cleanSel.slice(1)}`;
    }
  }

  const baseName = `${hostname}${suffix}`;
  let candidateName = baseName;
  let counter = 1;

  while (existingPresets.some(p => p.name === candidateName)) {
    counter++;
    candidateName = `${baseName} (${counter})`;
  }

  return candidateName;
}

async function saveSelection(finalSelector: string) {
  const currentUrl = window.location.href;
  const presets = await storage.getItem<Preset[]>('local:mangafit_presets') || [];
  const pattern = generateSmartPattern(currentUrl);
  
  const matched = presets.find(p => p.urlPattern === pattern && p.selector === finalSelector);
  if (matched) {
    matched.enabled = true;
  } else {
    presets.push({
      id: Date.now().toString(),
      name: generateUniquePresetName(window.location.hostname, finalSelector, presets),
      urlPattern: pattern,
      selector: finalSelector,
      width: 100,
      enabled: true,
    });
  }
  await storage.setItem('local:mangafit_presets', presets);
}
