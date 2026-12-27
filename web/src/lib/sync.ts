'use client';
import { useSyncExternalStore } from 'react';
import { mergeStates } from './merge';
import { emptyState, parseState } from './state';
import { getState, onStateChange, update, wipe } from './store';
import type { AppState } from './types';
import { cleanCode, cleanName, derive, fromB64, newKey, newRecoveryCode, open, openText, seal, sealText, toB64 } from './vault';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'https://phxpprrtmjdhhsfggeob.supabase.co/functions/v1/minii_sankhuu_api';
const KEY = 'minii-sankhuu-sync';
/** base = серверт байгаа хамгийн сүүлийн мэдэгдэж буй хувилбар */
interface Link { name: string; key: string; token: string; version: number; base: string; expired?: boolean }
export type Phase = 'synced' | 'syncing' | 'offline' | 'expired' | 'full' | 'error';
export interface Sync { name: string; phase: Phase }

export class ApiError extends Error { constructor(readonly code: string) { super(code); } }
export const ERRORS: Record<string, string> = {
  wrong: 'Нэвтрэх нэр эсвэл нууц үг буруу байна.',
  'name-taken': 'Энэ нэрийг өөр хүн авсан байна. Өөр нэр сонгоно уу.',
  'slow-down': 'Хэт олон удаа оролдлоо. Нэг минут хүлээгээд дахин оролдоно уу.',
  offline: 'Сүлжээнд холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.',
  session: 'Нэвтрэлтийн хугацаа дууссан байна. Дахин нэвтэрнэ үү.',
  storage: 'Бүртгэлийн багтаамж түр дүүрсэн байна. Мэдээлэл энэ төхөөрөмж дээр хэвээр байгаа.',
  'too-large': 'Мэдээлэл хэт том болсон тул хадгалж чадсангүй.',
};
export const errorText = (e: unknown, wrong = ERRORS.wrong) => (e instanceof ApiError ? (e.code === 'wrong' ? wrong : ERRORS[e.code]) : undefined) ?? 'Алдаа гарлаа. Түр хүлээгээд дахин оролдоно уу.';

async function api<T>(method: string, path: string, body?: unknown, token = readLink()?.token): Promise<T> {
  let res: Response;
  try { res = await fetch(`${API}/${path}`, { method, headers: { 'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); } catch { throw new ApiError('offline'); }
  const data = await res.json().catch(() => ({ error: 'server' })) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? 'server');
  return data;
}

const readLink = (): Link | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Link | null; } catch { return null; } };
let phase: Phase = 'syncing';
let view: Sync | null | undefined;
const listeners = new Set<() => void>();
const refresh = () => { const l = readLink(); view = l && { name: l.name, phase: l.expired ? 'expired' : phase }; listeners.forEach((f) => f()); };
const setPhase = (p: Phase) => { phase = p; refresh(); };
const writeLink = (l: Link | null) => { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); refresh(); };
const text = (s: AppState) => JSON.stringify(parseState(s));
const parse = (s: string) => parseState(JSON.parse(s));

/** undefined = ачаалж байна, null = бүртгэлгүй */
export const useSync = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => { if (view === undefined) refreshQuiet(); return view; }, () => undefined);
function refreshQuiet() { const l = readLink(); view = l && { name: l.name, phase: l.expired ? 'expired' : phase }; }

let running: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  if (!running) {
    const job = async () => { await run(); };
    running = (navigator.locks ? navigator.locks.request('minii-sankhuu-sync', job) : job()).finally(() => { running = null; });
  }
  return running;
}
async function run() {
  if (!readLink() || readLink()!.expired || getState().demo) return;
  setPhase('syncing');
  const used = readLink()!.token;
  try {
    for (let i = 0; i < 5; i++) {
      let link = readLink();
      if (!link) return;
      const key = fromB64(link.key);
      // Хөтөч үндсэн мэдээллийг цэвэрлэсэн бол "бүгдийг устгасан" гэж ойлгож болохгүй.
      const base = parse(link.base);
      if (base.onboarded && !getState().onboarded) update(() => base);
      const remote = await api<{ version: number; data: string | null }>('GET', `vault?since=${link.version}`);
      if (remote.data !== null) {
        const theirs = parse(await openText(key, remote.data));
        if (readLink()?.key !== link.key) return;
        const mine = getState();
        update(() => (text(mine) === link!.base ? theirs : mergeStates(parse(link!.base), mine, theirs)));
        link = { ...link, version: remote.version, base: text(theirs) };
        writeLink(link);
      }
      const sending = text(getState());
      if (sending === link.base) return setPhase('synced');
      try {
        const { version } = await api<{ version: number }>('PUT', `vault?version=${link.version}`, await sealText(key, sending));
        if (readLink()?.key !== link.key) return;
        writeLink({ ...link, version, base: sending });
      } catch (e) { if (!(e instanceof ApiError && e.code === 'conflict')) throw e; }
    }
    setPhase('error');
  } catch (e) {
    const code = e instanceof ApiError ? e.code : 'server';
    if (code === 'session') { const l = readLink(); if (l && l.token === used) writeLink({ ...l, expired: true }); }
    setPhase(code === 'offline' ? 'offline' : code === 'too-large' || code === 'storage' ? 'full' : 'error');
  }
}

/** Өөрчлөлт бүрийн дараа, хуудас нээгдэх, сүлжээ сэргэхэд синк хийнэ. */
export function startSync() {
  let timer: ReturnType<typeof setTimeout>;
  const soon = () => { if (!readLink()) return; clearTimeout(timer); timer = setTimeout(() => void syncNow(), 1500); };
  const now = () => { if (document.visibilityState === 'visible' && readLink()) void syncNow(); };
  // Синк өөрөө төлөвийг шинэчилдэг тул өөрчлөлт байгаа эсэхийг шалгана.
  const off = onStateChange(() => { const l = readLink(); if (l && !getState().demo && text(getState()) !== l.base) soon(); });
  const storage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) refresh(); };
  window.addEventListener('online', now); window.addEventListener('storage', storage); document.addEventListener('visibilitychange', now);
  now();
  return () => { off(); clearTimeout(timer); window.removeEventListener('online', now); window.removeEventListener('storage', storage); document.removeEventListener('visibilitychange', now); };
}

export async function signUp(rawName: string, password: string) {
  const name = cleanName(rawName), code = newRecoveryCode(), key = newKey();
  const [p, r] = await Promise.all([derive(name, password), derive(name, cleanCode(code))]);
  const base = text(getState().demo ? emptyState() : getState());
  const { version, token } = await api<{ version: number; token: string }>('POST', 'signup', { name, auth: p.auth, recovery: r.auth, keyPassword: await seal(p.wrap, key), keyRecovery: await seal(r.wrap, key), data: await sealText(key, base) });
  if (getState().demo) wipe();
  writeLink({ name, key: toB64(key), token, version, base });
  setPhase('synced');
  return code;
}

/** Энэ төхөөрөмж дээр өөр мэдээлэл байвал алийг үлдээхийг асуух функц буцаана. */
async function connect(name: string, key: Uint8Array<ArrayBuffer>, token: string) {
  const { version, data } = await api<{ version: number; data: string }>('GET', 'vault?since=0', undefined, token);
  const theirs = parse(await openText(key, data)), old = readLink(), mine = getState();
  const link = { name, key: toB64(key), token, version, base: text(theirs) };
  const finish = (keep: 'account' | 'device') => { if (keep === 'account') update(() => theirs); writeLink(link); void syncNow(); };
  if (old?.name === name && old.key === link.key) { writeLink({ ...old, token, expired: false }); void syncNow(); return null; }
  const local = mine.onboarded && !mine.demo;
  if (local && theirs.onboarded && text(mine) !== link.base) return finish;
  finish(local && !theirs.onboarded ? 'device' : 'account');
  return null;
}
export async function signIn(rawName: string, password: string) {
  const name = cleanName(rawName), p = await derive(name, password);
  const { key, token } = await api<{ key: string; token: string }>('POST', 'login', { name, auth: p.auth });
  return connect(name, await open(p.wrap, key), token);
}
export async function recover(rawName: string, code: string, password: string) {
  const name = cleanName(rawName);
  const [r, p] = await Promise.all([derive(name, cleanCode(code)), derive(name, password)]);
  const key = await open(r.wrap, (await api<{ key: string }>('POST', 'recover', { name, recovery: r.auth })).key);
  const { token } = await api<{ token: string }>('POST', 'reset', { name, recovery: r.auth, auth: p.auth, keyPassword: await seal(p.wrap, key) });
  return connect(name, key, token);
}
export async function changePassword(oldPassword: string, password: string) {
  const link = readLink()!;
  const [o, p] = await Promise.all([derive(link.name, oldPassword), derive(link.name, password)]);
  await api('POST', 'password', { auth: o.auth, newAuth: p.auth, keyPassword: await seal(p.wrap, fromB64(link.key)) });
}
/** false = хадгалагдаагүй өөрчлөлт үлдсэн тул гараагүй */
export async function signOut(force = false) {
  if (!force) { await syncNow(); await syncNow(); const l = readLink(); if (l && !getState().demo && text(getState()) !== l.base) return false; }
  await api('POST', 'logout').catch(() => {});
  writeLink(null); wipe();
  return true;
}
/** Мэдээллийг энэ төхөөрөмж дээр үлдээж, бүртгэлээс салгана. */
export const unlink = () => writeLink(null);
export async function deleteAccount(password: string) {
  const p = await derive(readLink()!.name, password);
  await api('POST', 'delete', { auth: p.auth });
  writeLink(null); wipe();
}
