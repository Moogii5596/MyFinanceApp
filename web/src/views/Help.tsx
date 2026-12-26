'use client';
import { useState } from 'react';
import { Field, MoneyField } from '@/components/fields';
import { assess, proportionalOffers } from '@/lib/assess';
import { iso } from '@/lib/dates';
import { money } from '@/lib/format';
import { ASKS, buildLetter, REASONS, type Ask } from '@/lib/letter';
import { useAppState } from '@/lib/store';
import type { AppState } from '@/lib/types';

export function Help() {
  const state = useAppState();
  return (
    <>
      <h1>Төлбөр хүрэхгүй бол</h1>
      <p className="lead">Чимээгүй хоцрохоос өмнө ярьсан нь дээр. Дараах дарааллаар яв.</p>
      <ol className="steps">
        <li><h2>Амьжиргаагаа түрүүлж тусгаарла</h2><p>Хоол, байр, дулаан, эм, ажилдаа явах мөнгөө салга. Үлдсэн нь л өрөнд гаргах бодит дүн.</p></li>
        <li><h2>Шинэ зээл авах, сунгахаа түр зогсоо</h2><p>Нэг төлбөрийг дарахын тулд авсан зээл дараа сард хоёр төлбөр болдог.</p></li>
        <li><h2>Төлөх өдрөөсөө өмнө холбогд</h2><p>Зээлдүүлэгч бүрт бодитоор төлж чадах дүнгээ хэл. Зөвшөөрөх эсэх нь тэдний шийдвэр тул ярьсан зүйлээ бичгээр баталгаажуул.</p></li>
        <li><h2>Тохирсон нөхцөлөө энд шинэчил</h2><p>Шинэ сарын төлбөрөө Өрүүд хэсэгт оруулахад төлөвлөгөө дахин гарна.</p></li>
      </ol>
      {state?.onboarded && <Offers state={state} />}
      <Letter state={state} />
      <section><h2>Болгоомжлох зүйл</h2><ul className="plain">
        <li>"Өрийг чинь тэглэж өгнө" гээд урьдчилгаа мөнгө нэхвэл бүү шилжүүл.</li>
        <li>Банкны нууц үг, нэг удаагийн код, цахим гарын үсгээ хэнд ч бүү өг.</li>
        <li>Ойлгоогүй гэрээндээ гарын үсэг бүү зур. Шүүхийн бичиг ирсэн бол хугацааг нь өнгөрөөлгүй хуульчаас зөвлөгөө ав.</li>
        <li>Дарамт хэтэрч, өөртөө хор хүргэх бодол төрвөл ганцаараа бүү үлд. Итгэдэг хүндээ яг одоо хэлж, яаралтай үед 103 руу залга.</li>
      </ul></section>
    </>
  );
}

function Offers({ state }: { state: AppState }) {
  const a = assess(state);
  if (!a.active.length) return null;
  return (
    <section><h2>Хэнд хэдийг санал болгох вэ</h2>
      <p>Амьжиргааны дараа үлдэх {money(a.available)}-ийг өр бүрийн төлбөрт хувь тэнцүүлж хуваасан.{a.surplus >= 0 && ' Одоогоор заавал төлөх дүн бүгд багтаж байна.'}</p>
      <div className="scroll"><table><thead><tr><th>Өр</th><th>Одоо төлөх</th><th>Чадах дүн</th></tr></thead>
        <tbody>{proportionalOffers(a.active, a.available).map(({ debt, offer }) => <tr key={debt.id}><td>{debt.name}</td><td>{money(debt.minPayment)}</td><td><b>{money(offer)}</b></td></tr>)}</tbody></table></div>
      <p className="hint">Энэ бол ярианы эхлэл. Барьцаатай эсвэл хугацаа хэтэрсэн зээл байвал түрүүлж ярьж, хохирол ихтэйг нь эхэлж шийдээрэй.</p>
    </section>
  );
}

function Letter({ state }: { state: AppState | null }) {
  const offers = state?.onboarded ? proportionalOffers(state.debts, assess(state).available) : [];
  const [debtId, setDebtId] = useState('');
  const [name, setName] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [ask, setAsk] = useState<Ask>('lower');
  const [months, setMonths] = useState(3);
  const [manual, setManual] = useState<number | null>(null);
  const [copied, setCopied] = useState('');
  const chosen = offers.find((o) => o.debt.id === debtId) ?? offers[0];
  const offer = manual ?? chosen?.offer ?? 0;
  const text = buildLetter({ creditor: chosen ? `[${chosen.debt.name} олгосон байгууллага]` : '[Байгууллагын нэр]', name: name.trim(), reason, ask, offer, months, date: iso(new Date()) });
  const needsOffer = ask !== 'pause' && offer === 0;
  return (
    <section><h2>Хүсэлтийн загвар</h2>
      <div className="split">
        <div className="panel stack">
          {offers.length > 0 && <Field label="Аль өр">{(id) => <select id={id} value={chosen?.debt.id} onChange={(e) => { setDebtId(e.target.value); setManual(null); }}>{offers.map((o) => <option key={o.debt.id} value={o.debt.id}>{o.debt.name}</option>)}</select>}</Field>}
          <Field label="Юу хүсэх">{(id) => <select id={id} value={ask} onChange={(e) => setAsk(e.target.value as Ask)}>{Object.entries(ASKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          {ask !== 'pause' && <MoneyField label="Сард төлж чадах дүн" value={offer} onChange={setManual} />}
          {ask !== 'extend' && <Field label="Хэдэн сар">{(id) => <select id={id} value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[1, 2, 3, 6, 12].map((m) => <option key={m}>{m}</option>)}</select>}</Field>}
          <Field label="Шалтгаан">{(id) => <select id={id} value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>}</Field>
          <Field label="Таны нэр" hint="Хадгалагдахгүй.">{(id) => <input id={id} value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />}</Field>
        </div>
        <div>
          <pre className="letter">{text}</pre>
          {needsOffer && <p className="notice warn">Төлж чадах дүнгээ оруул. Одоогоор юу ч төлж чадахгүй бол "Төлбөрийг түр хойшлуулах"-ыг сонго.</p>}
          <div className="row"><button className="primary" disabled={needsOffer} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied('Хуулагдлаа'); } catch { setCopied('Хуулж чадсангүй. Бичвэрийг гараар сонгож хуулна уу.'); } setTimeout(() => setCopied(''), 4000); }}>Бичвэрийг хуулах</button><span role="status">{copied}</span></div>
          <p className="hint">[Хаалтан] доторхыг илгээхээсээ өмнө бөглөөрэй.</p>
        </div>
      </div>
    </section>
  );
}
