'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { group, parseDecimal, parseMoney } from '@/lib/format';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, hint ? `${id}h` : undefined)}
      {hint && <p className="hint" id={`${id}h`}>{hint}</p>}
    </div>
  );
}

export function MoneyField({ label, hint, value, onChange, autoFocus }: { label: string; hint?: ReactNode; autoFocus?: boolean; value: number; onChange: (n: number) => void }) {
  return (
    <Field label={label} hint={hint}>
      {(id, h) => (
        <div className="affix">
          <input id={id} autoFocus={autoFocus} aria-describedby={h} inputMode="numeric" autoComplete="off" placeholder="0" value={value ? group(value) : ''} onChange={(e) => onChange(parseMoney(e.target.value))} />
          <span aria-hidden>₮</span>
        </div>
      )}
    </Field>
  );
}

export function DecimalField({ label, hint, value, onChange, unit }: { label: string; hint?: ReactNode; value: number; onChange: (n: number) => void; unit: string }) {
  const [text, setText] = useState(value ? String(value) : '');
  // Гаднаас өөрчлөгдсөн үед л бичвэрийг солино, эс бөгөөс "2." бичих боломжгүй болно.
  useEffect(() => { setText((t) => (parseDecimal(t) === value ? t : value ? String(value) : '')); }, [value]);
  return (
    <Field label={label} hint={hint}>
      {(id, h) => (
        <div className="affix">
          <input id={id} aria-describedby={h} inputMode="decimal" autoComplete="off" placeholder="0" value={text} onChange={(e) => { setText(e.target.value); onChange(parseDecimal(e.target.value)); }} />
          <span aria-hidden>{unit}</span>
        </div>
      )}
    </Field>
  );
}

export function Choice<T extends string>({ legend, options, value, onChange }: { legend: string; options: { value: T; label: string; note?: string }[]; value: T; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className={o.value === value ? 'on' : ''}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span><b>{o.label}</b>{o.note && <small>{o.note}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head"><h2 id={id}>{title}</h2><button type="button" className="quiet" onClick={onClose}>Хаах</button></div>
      {children}
    </dialog>
  );
}
