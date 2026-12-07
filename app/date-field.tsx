'use client';

import { useId, useRef, useState } from 'react';
import { DateCalendar } from './game-calendar';

const displayDate = (iso: string) => iso.split('-').reverse().join('/');
function parseDate(value: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return '';
  const iso = value.split('/').reverse().join('-');
  return new Date(iso+'T12:00:00Z').toJSON()?.slice(0,10) === iso ? iso : '';
}

export default function DateField({value,label,name}:{value:string;label:string;name:string}) {
  const [text,setText] = useState(displayDate(value));
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const iso = parseDate(text);

  return <div className="entry-date">
    <label htmlFor={inputId}>{label}</label>
    <div className="entry-date-control">
      <input ref={input} id={inputId} className="date-text" type="text" inputMode="numeric" dir="ltr"
        placeholder="DD/MM/YYYY" value={text} required maxLength={10}
        onChange={event=>{
          const raw = event.target.value;
          const next = /^\d{8}$/.test(raw) ? raw.slice(0,2)+'/'+raw.slice(2,4)+'/'+raw.slice(4) : raw;
          setText(next);
          event.currentTarget.setCustomValidity(!next || parseDate(next) ? '' : 'יש להזין תאריך בפורמט DD/MM/YYYY');
        }}/>
      <DateCalendar value={iso || value} onSelect={date=>{
        setText(displayDate(date));
        input.current?.setCustomValidity('');
      }}/>
      <input type="hidden" name={name} value={iso}/>
    </div>
  </div>;
}
