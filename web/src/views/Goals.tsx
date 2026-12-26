'use client';
import { useState } from 'react';
import { Field, Modal, MoneyField } from '@/components/fields';
import { Ready } from '@/components/Shell';
import { fromIso, iso } from '@/lib/dates';
import { money, monthYear, percent } from '@/lib/format';
import { goalPace, goalSaved, totalBalance } from '@/lib/money';
import { newId, update } from '@/lib/store';
import type { AppState, Goal } from '@/lib/types';

export function Goals() { return <Ready>{(s) => <Body state={s} />}</Ready>; }
const put = (g: Goal) => update((s) => ({ ...s, goals: s.goals.some((x) => x.id === g.id) ? s.goals.map((x) => (x.id === g.id ? g : x)) : [...s.goals, g] }));

function Body({ state }: { state: AppState }) {
  const [edit, setEdit] = useState<Partial<Goal> | null>(null);
  const [move, setMove] = useState<{ goal: Goal; sign: 1 | -1 } | null>(null);
  const today = new Date();
  const buffer = Math.max(300_000, Math.round(state.profile.essentials / 100_000) * 100_000);
  const reserved = state.goals.reduce((n, g) => n + goalSaved(g), 0), unassigned = totalBalance(state) - reserved;
  return (
    <>
      <div className="head title"><h1>Зорилго</h1><button className="primary" onClick={() => setEdit({})}>Зорилго нэмэх</button></div>
      {state.goals.length === 0 && <section><p className="lead">Юунд, хэдийг, хэзээ гэдгээ тогтоовол сард хэдийг хийхийг тооцоолно.</p><div className="notice"><b>Нөөц мөнгөнөөс эхлэх үү?</b> Нэг сарын амьжиргааны зардал буюу {money(buffer)} нь гэнэтийн үед зээл авахаас сэргийлнэ.<div className="row"><button onClick={() => setEdit({ name: 'Нөөц мөнгө', target: buffer })}>Нөөц мөнгөний зорилго</button></div></div></section>}
      {state.goals.length > 0 && <p>Зорилгод <b>{money(reserved)}</b> тусгаарласан. {unassigned >= 0 ? <>Дансанд зорилгогүй <b>{money(unassigned)}</b> байна.</> : <span className="late">Энэ нь дансанд байгаагаас {money(-unassigned)} их байна.</span>}</p>}
      {state.goals.map((g) => {
        const saved = goalSaved(g), p = Math.max(0, Math.min(100, (saved / g.target) * 100)), pace = goalPace(g, today), done = saved >= g.target;
        return <article key={g.id} className="debt"><div className="head"><div><h2>{g.name}</h2><small>{done ? 'Зорилгодоо хүрлээ' : g.deadline ? (pace === null ? <span className="late">Хугацаа өнгөрсөн</span> : `${monthYear(fromIso(g.deadline))} хүртэл`) : 'Хугацаагүй'}</small></div><strong>{percent(Math.floor((saved / g.target) * 100))}</strong></div>
          <div className="meter" role="progressbar" aria-label={g.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}><i style={{ width: `${p}%` }} /></div>
          <p>{money(saved)} / {money(g.target)}.{pace !== null && <> Хугацаандаа хүрэхэд сард <b>{money(pace)}</b>.</>}</p>
          <div className="row"><button className="primary" onClick={() => setMove({ goal: g, sign: 1 })}>Мөнгө хийх</button>{saved > 0 && <button onClick={() => setMove({ goal: g, sign: -1 })}>Авах</button>}<button className="quiet" onClick={() => setEdit(g)}>Засах</button></div></article>;
      })}
      <p className="hint">Зорилгод хийсэн мөнгө данснаас хасагдахгүй, "чөлөөтэй мөнгө"-нөөс тусгаарлагдана. Зорилгоо биелүүлж мөнгөө зарахдаа эндээс авч, гүйлгээнд зарлагаа бичээрэй.</p>
      {edit && <GoalForm goal={edit} onClose={() => setEdit(null)} />}
      {move && <Move {...move} onClose={() => setMove(null)} />}
    </>
  );
}

function GoalForm({ goal, onClose }: { goal: Partial<Goal>; onClose: () => void }) {
  const [name, setName] = useState(goal.name ?? '');
  const [target, setTarget] = useState(goal.target ?? 0);
  const [deadline, setDeadline] = useState(goal.deadline ?? '');
  const [sure, setSure] = useState(false);
  return <Modal title={goal.id ? 'Зорилго засах' : 'Зорилго нэмэх'} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); if (!name.trim() || !target) return; put({ id: goal.id ?? newId(), name: name.trim(), target, deadline, entries: goal.entries ?? [] }); onClose(); }}>
    <Field label="Юунд">{(id) => <input id={id} autoFocus maxLength={60} value={name} placeholder="Жишээ нь: сургалтын төлбөр" onChange={(e) => setName(e.target.value)} />}</Field>
    <MoneyField label="Нийт хэдэн төгрөг" value={target} onChange={setTarget} />
    <Field label="Хэзээ гэхэд" hint="Хугацаагүй бол хоосон үлдээнэ.">{(id) => <input id={id} type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />}</Field>
    <div className="row"><button className="primary" disabled={!name.trim() || !target}>Хадгалах</button>{goal.id && <button type="button" className="danger" onClick={() => { if (!sure) return setSure(true); update((s) => ({ ...s, goals: s.goals.filter((x) => x.id !== goal.id) })); onClose(); }}>{sure ? 'Тийм, устгах' : 'Зорилгыг устгах'}</button>}</div>
  </form></Modal>;
}

function Move({ goal, sign, onClose }: { goal: Goal; sign: 1 | -1; onClose: () => void }) {
  const [amount, setAmount] = useState(sign === 1 ? goalPace(goal, new Date()) ?? 0 : 0);
  const over = sign === -1 && amount > goalSaved(goal);
  return <Modal title={`${goal.name}: ${sign === 1 ? 'мөнгө хийх' : 'мөнгө авах'}`} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); if (!amount || over) return; put({ ...goal, entries: [...goal.entries, { id: newId(), amount: amount * sign, date: iso(new Date()) }] }); onClose(); }}>
    <MoneyField autoFocus label="Дүн" value={amount} onChange={setAmount} hint={over ? `Энэ зорилгод ${money(goalSaved(goal))} байна.` : undefined} /><button className="primary" disabled={!amount || over}>{sign === 1 ? 'Мөнгө хийх' : 'Мөнгө авах'}</button></form></Modal>;
}
