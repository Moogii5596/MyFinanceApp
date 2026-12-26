'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Choice, Modal, MoneyField } from '@/components/fields';
import { iso } from '@/lib/dates';
import { parseState } from '@/lib/state';
import { download, update, useAppState, wipe } from '@/lib/store';
import type { AppState, Profile } from '@/lib/types';

export function Settings() {
  const state = useAppState();
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [asking, setAsking] = useState(false);
  const [incoming, setIncoming] = useState<AppState | null>(null);
  if (!state) return <p className="loading">Ачаалж байна…</p>;
  const p = state.profile;
  const set = (x: Partial<Profile>) => update((s) => ({ ...s, profile: { ...s.profile, ...x } }));
  const restore = (s: AppState) => { update(() => s); setIncoming(null); setMsg('Нөөцөөс сэргээлээ.'); };
  return (
    <>
      <h1>Тохиргоо</h1>
      {state.onboarded && <section className="stack"><h2>Орлого, зардал</h2>
        <div className="two"><MoneyField label="Сарын орлого" value={p.income} onChange={(income) => set({ income })} /><MoneyField label="Амьжиргааны зардал" value={p.essentials} onChange={(essentials) => set({ essentials })} hint="Зээлийн төлбөр орохгүй." /></div>
        <Choice legend="Төлбөрийн байдал" value={p.situation} onChange={(situation) => set({ situation })} options={[{ value: 'ok', label: 'Цагтаа төлж байна' }, { value: 'hard', label: 'Хүнд байна' }, { value: 'late', label: 'Зарим нь хоцорсон' }]} />
        <p className="hint">Өөрчлөлт шууд хадгалагдана.</p></section>}
      <section><h2>Нөөцлөх</h2><p>Мэдээлэл зөвхөн энэ хөтчид байгаа. Хөтчийн өгөгдлөө цэвэрлэвэл устах тул файлаар хадгалаарай. Файлд гүйлгээ, орлого, өрийн мэдээлэл тань нууцлалгүй бичигдэнэ.</p>
        <div className="row">
          {state.onboarded && <button onClick={() => download(`minii-sankhuu-${iso(new Date())}.json`, JSON.stringify(state, null, 2), 'application/json')}>Нөөц файл татах</button>}
          <label className="button">Файлаас сэргээх<input className="sr" type="file" accept="application/json,.json" onChange={async (e) => {
            const input = e.target, file = input.files?.[0];
            if (!file) return;
            try { const s = parseState(JSON.parse(await file.text())); if (state.onboarded) setIncoming(s); else restore(s); } catch { setMsg('Энэ файлыг уншиж чадсангүй. Миний санхүү аппаас татсан .json файлыг сонгоно уу.'); }
            input.value = '';
          }} /></label>
        </div>{msg && <p className="notice" role="status">{msg}</p>}</section>
      <section><h2>Нууцлал</h2><p>Таны оруулсан гүйлгээ, орлого, өр серверт илгээгдэхгүй. Энэ төхөөрөмжийг өөр хүн ашигладаг бол тэр хүн энэ хуудсыг нээж харж болно.</p>
        <button className="danger" onClick={() => setAsking(true)}>Бүх мэдээллээ устгах</button></section>
      {asking && <Modal title="Бүх мэдээллээ устгах уу?" onClose={() => setAsking(false)}><p>Гүйлгээ, данс, төсөв, зорилго, өр бүгд буцаагдахгүйгээр устана.</p><div className="row"><button className="danger" onClick={() => { wipe(); router.push('/'); }}>Бүгдийг устгах</button><button onClick={() => setAsking(false)}>Болих</button></div></Modal>}
      {incoming && <Modal title="Одоогийн мэдээллийг солих уу?" onClose={() => setIncoming(null)}><p>Файлд {incoming.txs.length} гүйлгээ, {incoming.debts.length} өр байна. Одоо байгаа мэдээлэл үүгээр солигдоно.</p><div className="row"><button className="primary" onClick={() => restore(incoming)}>Солих</button><button onClick={() => setIncoming(null)}>Болих</button></div></Modal>}
    </>
  );
}
