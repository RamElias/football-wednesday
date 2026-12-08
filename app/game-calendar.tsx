'use client';

import { useId, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { today } from '@/lib/model';

const weekdays = ['א','ב','ג','ד','ה','ו','ש'];
const format = (date: string) => date.split('-').reverse().join('/');
const iso = (date: Date) => date.toISOString().slice(0,10);
function nextWednesday() {
  const date = new Date(today()+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+(3-date.getUTCDay()+7)%7);
  return iso(date);
}

type CalendarProps = {
  value:string; disabled?:boolean; onSelect:(date:string)=>boolean|void;
};
export default function GameCalendar(props:CalendarProps & {savedDates:string[]; noGameDates:string[]}) {
  return <CalendarPicker {...props}/>;
}
export function DateCalendar(props:CalendarProps) {
  return <CalendarPicker {...props}/>;
}
function CalendarPicker({value,savedDates,noGameDates,disabled,onSelect}:CalendarProps & {savedDates?:string[];noGameDates?:string[]}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [month,setMonth] = useState(value.slice(0,7));
  const first = new Date(month+'-01T12:00:00Z');
  const monthLabel = new Intl.DateTimeFormat('he-IL',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const scheduled = savedDates ? nextWednesday() : undefined;
  const ordered = savedDates && scheduled ? [...new Set([...savedDates,scheduled])].filter(date=>!noGameDates?.includes(date)).sort() : [];
  const previous = [...ordered].reverse().find(date=>date<value);
  const next = ordered.find(date=>date>value);

  function shiftMonth(change:number) {
    const date = new Date(first);
    date.setUTCMonth(date.getUTCMonth()+change);
    setMonth(iso(date).slice(0,7));
  }
  function select(date:string) {
    if (onSelect(date)!==false) dialog.current?.close();
  }

  return <>
    <button type="button" className={savedDates?`secondary game-date-trigger${noGameDates?.includes(value) ? ' no-game-trigger' : ''}`:"calendar-picker-trigger"} aria-label={savedDates ? undefined : "פתיחת לוח שנה"} aria-haspopup="dialog" disabled={disabled}
      onClick={()=>{setMonth(value.slice(0,7));dialog.current?.showModal();}}>
      <CalendarDays size={18} aria-hidden="true"/>{savedDates && <><span>תאריך משחק</span><bdi>{format(value)}</bdi></>}
    </button>
    <dialog ref={dialog} className="game-calendar" aria-labelledby={titleId}>
      <div className="dialog-heading"><h2 id={titleId}>{savedDates?"בחירת משחק":"בחירת תאריך"}</h2><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>dialog.current?.close()}><X size={17}/></button></div>
      <div className="calendar-month">
        <button type="button" className="icon-button" aria-label="חודש קודם" onClick={()=>shiftMonth(-1)}><ChevronRight size={17}/></button>
        <b aria-live="polite">{monthLabel}</b>
        <button type="button" className="icon-button" aria-label="חודש הבא" onClick={()=>shiftMonth(1)}><ChevronLeft size={17}/></button>
      </div>
      <div className="calendar-grid">
        {weekdays.map(day=><span key={day} className="calendar-weekday" aria-hidden="true">{day}</span>)}
        {Array.from({length:first.getUTCDay()},(_,index)=><span key={'empty-'+index} aria-hidden="true"/>)}
        {Array.from({length:daysInMonth},(_,index)=>{
          const day = index+1;
          const date = month+'-'+String(day).padStart(2,'0');
          const saved = savedDates?.includes(date);
          const noGame = noGameDates?.includes(date);
          const upcoming = !saved && date===scheduled;
          return <button type="button" key={date} aria-label={format(date)+(noGame?' · לא התקיים משחק':saved?' · משחק שמור':upcoming?' · משחק רביעי הקרוב':'')}
            aria-pressed={date===value} className={noGame?'no-game-day':saved?'saved-day':upcoming?'upcoming-day':undefined} onClick={()=>select(date)}>{day}</button>;
        })}
      </div>
      {savedDates ? <><div className="calendar-legend"><span><i className="saved-day"/>משחק שמור</span><span><i className="upcoming-day"/>רביעי הקרוב</span><span><i className="no-game-day"/>לא התקיים משחק</span></div>
      <div className="calendar-jumps">
        <button type="button" className="secondary" disabled={!previous} onClick={()=>previous && select(previous)}><ChevronRight size={16}/>משחק קודם</button>
        <button type="button" className="secondary" disabled={!next} onClick={()=>next && select(next)}>משחק הבא<ChevronLeft size={16}/></button>
      </div></> : <div className="calendar-jumps"><button type="button" className="secondary" onClick={()=>select(today())}>בחירת היום</button></div>}
    </dialog>
  </>;
}
