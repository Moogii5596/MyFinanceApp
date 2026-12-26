'use client';
import { useSyncExternalStore } from 'react';
import { emptyState, parseState } from './state';
import type { AppState } from './types';

const KEY = 'minii-sankhuu-v1';
let current: AppState | null = null;
let problem: 'save' | 'corrupt' | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function load(): AppState {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { problem = 'save'; }
  if (!raw) return emptyState();
  try { return parseState(JSON.parse(raw)); } catch {
    // Гэмтсэн өгөгдлийг дарж бичихээс өмнө хуулбарлана.
    problem = 'corrupt';
    try { localStorage.setItem(`${KEY}-corrupt`, raw); } catch { /* сануулга аль хэдийн гарна */ }
    return emptyState();
  }
}
const snapshot = () => (current ??= load());

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { current = null; notify(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
}

export function update(fn: (s: AppState) => AppState) {
  current = fn(snapshot());
  try { localStorage.setItem(KEY, JSON.stringify(current)); if (problem === 'save') problem = null; } catch { problem = 'save'; }
  notify();
}
export function wipe() {
  current = emptyState(); problem = null;
  try { localStorage.removeItem(KEY); localStorage.removeItem(`${KEY}-corrupt`); } catch { problem = 'save'; }
  notify();
}
export const getState = () => snapshot();
export const onStateChange = subscribe;
/** null = хөтөч дээр ачаалж дуусаагүй */
export const useAppState = () => useSyncExternalStore<AppState | null>(subscribe, snapshot, () => null);
export const useProblem = () => useSyncExternalStore(subscribe, () => problem, () => null);
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
