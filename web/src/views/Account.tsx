'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Field, Modal } from '@/components/fields';
import { changePassword, deleteAccount, errorText, recover, signIn, signOut, signUp, syncNow, unlink, useSync, type Phase, type Sync } from '@/lib/sync';
import { download, useAppState } from '@/lib/store';
import { cleanCode, cleanName, validName } from '@/lib/vault';

export const PHASES: Record<Phase, string> = {
  synced: 'Бүх мэдээлэл хадгалагдсан.', syncing: 'Хадгалж байна…', offline: 'Сүлжээгүй байна. Холбогдмогц хадгална.',
  expired: 'Дахин нэвтрэх шаардлагатай.', full: 'Багтаамж дүүрсэн тул бүртгэлд хадгалж чадсангүй. Мэдээлэл энэ төхөөрөмж дээр хэвээр байгаа.', error: 'Хадгалж чадсангүй. Дараа дахин оролдоно.',
};
type Mode = 'up' | 'in' | 'forgot';
type Finish = (keep: 'account' | 'device') => void;

export function Account() {
  const state = useAppState(), sync = useSync(), router = useRouter();
  const [mode, setMode] = useState<Mode>('up');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [finish, setFinish] = useState<{ run: Finish } | null>(null);
  useEffect(() => { if (location.hash === '#login') setMode('in'); }, []);
  if (!state || sync === undefined) return <p className="loading">Ачаалж байна…</p>;
  if (code) return <Recovery name={name} code={code} onDone={() => { setCode(''); if (!state.onboarded) router.push('/start'); }} />;
  if (finish) return <section className="stack"><h1>Аль мэдээллийг үлдээх вэ?</h1><p>Энэ төхөөрөмж дээр {state.txs.length} гүйлгээтэй мэдээлэл байна. Таны бүртгэлд ч бас мэдээлэл бий.</p>
    <div className="row"><button className="primary" onClick={() => { finish.run('account'); router.push('/'); }}>Бүртгэл дэх мэдээлэл</button><button onClick={() => { finish.run('device'); router.push('/'); }}>Энэ төхөөрөмжийн мэдээлэл</button></div>
    <p className="hint">Сонгоогүй мэдээлэл устана. Хоёуланг нь хадгалах бол эхлээд энэ төхөөрөмжийнхийг файлаар татаж авна уу.</p>
    <div className="row"><button className="quiet" onClick={() => download('minii-sankhuu-tuhuurumj.json', JSON.stringify(state, null, 2), 'application/json')}>Төхөөрөмжийн мэдээллийг татах</button></div></section>;
  if (sync && sync.phase !== 'expired') return <Signed sync={sync} />;
  const current = sync ? (mode === 'forgot' ? 'forgot' : 'in') : mode;
  const done = (f: Finish | null) => { if (f) setFinish({ run: f }); else router.push('/'); };
  return (
    <>
      <h1>{current === 'up' ? 'Бүртгэл үүсгэх' : current === 'in' ? 'Нэвтрэх' : 'Нууц үг сэргээх'}</h1>
      {sync ? <p className="notice warn">Нэвтрэлтийн хугацаа дууссан. Энэ төхөөрөмж дээрх мэдээлэл хэвээр байгаа, дахин нэвтэрмэгц хадгална.</p> : current === 'up' && <p className="lead">Утас солих, гээх үед мэдээлэл тань алдагдахгүй. Утас, компьютер дээрээ зэрэг ашиглана.</p>}
      {!sync && current !== 'forgot' && <div className="tabs" role="group" aria-label="Бүртгэл"><button aria-pressed={current === 'up'} onClick={() => setMode('up')}>Бүртгэл үүсгэх</button><button aria-pressed={current === 'in'} onClick={() => setMode('in')}>Нэвтрэх</button></div>}
      <Form key={current} mode={current} fixedName={sync?.name} onSubmit={async (f) => {
        if (current === 'up') { const c = await signUp(f.name, f.password); setName(cleanName(f.name)); setCode(c); }
        else done(await (current === 'in' ? signIn(f.name, f.password) : recover(f.name, f.code, f.password)));
      }} />
      {current === 'in' && <button className="link" onClick={() => setMode('forgot')}>Нууц үгээ мартсан</button>}
      {current === 'forgot' && <button className="link" onClick={() => setMode('in')}>Нэвтрэх рүү буцах</button>}
      {sync && <button className="link" onClick={unlink}>Бүртгэлгүй үргэлжлүүлэх</button>}
      <p className="hint">Мэдээлэл тань энэ төхөөрөмж дээр шифрлэгдээд хадгалагдана. Таны нууц үг эсвэл сэргээх кодгүйгээр хэн ч, бид ч уншиж чадахгүй.</p>
    </>
  );
}

const MIN = 10;
function Form({ mode, fixedName, onSubmit }: { mode: Mode; fixedName?: string; onSubmit: (f: { name: string; password: string; code: string }) => Promise<void> }) {
  const [name, setName] = useState(fixedName ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form className="stack" noValidate onSubmit={async (e) => {
      e.preventDefault();
      if (!validName(name)) return setError('Нэвтрэх нэр 3–40 тэмдэгт, зөвхөн үсэг, тоо, цэг, зураас байна.');
      if (mode === 'forgot' && cleanCode(code).length !== 20) return setError('Сэргээх код 20 тэмдэгттэй байх ёстой.');
      if (mode === 'in' ? !password : password.length < MIN) return setError(mode === 'in' ? 'Нууц үгээ оруулна уу.' : `Нууц үг ${MIN}-аас доошгүй тэмдэгт байна.`);
      setBusy(true); setError('');
      try { await onSubmit({ name, password, code }); } catch (x) { setError(errorText(x, mode === 'forgot' ? 'Нэвтрэх нэр эсвэл сэргээх код буруу байна.' : undefined)); setBusy(false); }
    }}>
      <Field label="Нэвтрэх нэр" hint={mode === 'up' ? 'Жишээ нь: bold.erdene. Имэйл, утасны дугаар шаардлагагүй.' : undefined}>{(id, h) => <input id={id} aria-describedby={h} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={40} readOnly={!!fixedName} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      {mode === 'forgot' && <Field label="Сэргээх код" hint="Бүртгэл үүсгэхэд өгсөн 20 тэмдэгт.">{(id, h) => <input id={id} aria-describedby={h} autoComplete="off" spellCheck={false} maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>}
      <Field label={mode === 'forgot' ? 'Шинэ нууц үг' : 'Нууц үг'} hint={mode !== 'in' ? `${MIN}-аас доошгүй тэмдэгт. Гурав, дөрвөн үг нийлүүлбэл тогтооход амар.` : undefined}>{(id, h) => <input id={id} aria-describedby={h} type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Нууц үгийг харуулах</label>
      {error && <p className="notice warn" role="alert">{error}</p>}
      <div className="row"><button className="primary big" disabled={busy}>{busy ? 'Түр хүлээнэ үү…' : mode === 'up' ? 'Бүртгэл үүсгэх' : mode === 'in' ? 'Нэвтрэх' : 'Нууц үг солих'}</button></div>
    </form>
  );
}

function Recovery({ name, code, onDone }: { name: string; code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => { scrollTo(0, 0); }, []);
  return <section className="stack"><h1>Сэргээх кодоо хадгал</h1>
    <p className="lead">Нууц үгээ мартвал зөвхөн энэ кодоор сэргээнэ. Код дахин харагдахгүй, бид ч сэргээж өгч чадахгүй.</p>
    <p className="code">{code}</p>
    <div className="row"><button onClick={() => download('minii-sankhuu-sergeeh-kod.txt', `Миний санхүү\nНэвтрэх нэр: ${name}\nСэргээх код: ${code}\n`, 'text/plain;charset=utf-8')}>Файлаар татах</button></div>
    <p>Цаасан дээр бичих эсвэл дэлгэцийн зургийг авч, өөр хүн харахгүй газар хадгалаарай.</p>
    <label className="check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> Кодоо хадгалсан</label>
    <div className="row"><button className="primary big" disabled={!saved} onClick={onDone}>Үргэлжлүүлэх</button></div></section>;
}

function Signed({ sync }: { sync: Sync }) {
  const router = useRouter();
  const [ask, setAsk] = useState<'password' | 'delete' | 'unsaved' | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const leave = async (force = false) => { setBusy(true); if (await signOut(force)) router.push('/'); else { setBusy(false); setAsk('unsaved'); } };
  return <>
    <h1>Бүртгэл</h1>
    <p><b>{sync.name}</b></p><p className={sync.phase === 'synced' || sync.phase === 'syncing' ? 'notice good' : 'notice warn'} role="status">{PHASES[sync.phase]}</p>
    <div className="row">{sync.phase !== 'synced' && sync.phase !== 'syncing' && <button onClick={() => void syncNow()}>Дахин оролдох</button>}<button onClick={() => { setMsg(''); setAsk('password'); }}>Нууц үг солих</button><button disabled={busy} onClick={() => void leave()}>Гарах</button></div>
    {msg && <p className="notice good" role="status">{msg}</p>}
    <p className="hint">Гарахад мэдээлэл энэ төхөөрөмжөөс арилж, бүртгэлд тань үлдэнэ. Өөр төхөөрөмж дээр ашиглах бол тэнд <b>Нэвтрэх</b> хэсгээс орно.</p>
    <section><h2>Бүртгэлээ устгах</h2><p>Сервер дээрх болон энэ төхөөрөмж дээрх бүх мэдээлэл устана.</p><button className="danger" onClick={() => setAsk('delete')}>Бүртгэл, бүх мэдээллээ устгах</button></section>
    <p><Link href="/settings">Тохиргоо руу буцах</Link></p>
    {ask === 'unsaved' && <Modal title="Хадгалагдаагүй өөрчлөлт байна" onClose={() => setAsk(null)}><p>Сүүлийн өөрчлөлтийг бүртгэлд хадгалж чадсангүй. Одоо гарвал тэр өөрчлөлт устана.</p><div className="row"><button className="danger" onClick={() => void leave(true)}>Устгаад гарах</button><button onClick={() => setAsk(null)}>Болих</button></div></Modal>}
    {(ask === 'password' || ask === 'delete') && <Confirm kind={ask} onClose={() => setAsk(null)} onDone={() => { if (ask === 'delete') router.push('/'); else { setAsk(null); setMsg('Нууц үг солигдлоо. Бусад төхөөрөмж дээрээ дахин нэвтэрнэ үү.'); } }} />}
  </>;
}

function Confirm({ kind, onClose, onDone }: { kind: 'password' | 'delete'; onClose: () => void; onDone: () => void }) {
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Modal title={kind === 'password' ? 'Нууц үг солих' : 'Бүртгэлээ устгах уу?'} onClose={onClose}><form className="stack" noValidate onSubmit={async (e) => {
    e.preventDefault();
    if (kind === 'password' && next.length < MIN) return setError(`Шинэ нууц үг ${MIN}-аас доошгүй тэмдэгт байна.`);
    setBusy(true); setError('');
    try { await (kind === 'password' ? changePassword(old, next) : deleteAccount(old)); onDone(); } catch (x) { setError(errorText(x, 'Нууц үг буруу байна.')); setBusy(false); }
  }}>
    {kind === 'delete' && <p>Энэ үйлдлийг буцаах боломжгүй. Үргэлжлүүлэх бол нууц үгээ оруулна уу.</p>}
    <Field label={kind === 'password' ? 'Одоогийн нууц үг' : 'Нууц үг'}>{(id) => <input id={id} type="password" autoFocus autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} />}</Field>
    {kind === 'password' && <Field label="Шинэ нууц үг" hint={`${MIN}-аас доошгүй тэмдэгт.`}>{(id, h) => <input id={id} aria-describedby={h} type="password" autoComplete="new-password" maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} />}</Field>}
    {error && <p className="notice warn" role="alert">{error}</p>}
    <button className={kind === 'password' ? 'primary' : 'danger'} disabled={busy || !old}>{busy ? 'Түр хүлээнэ үү…' : kind === 'password' ? 'Солих' : 'Бүгдийг устгах'}</button>
  </form></Modal>;
}
