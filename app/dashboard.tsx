'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronLeft, CircleDollarSign, ClipboardList, Download, Link2, LockKeyhole, LogOut, Minus, Plus, Search, Users, Wallet, X } from 'lucide-react';
import { categories, gameCost, isWednesday, money, playerStats, rate, shortDate, today, total, wednesday, type Change, type Expense, type Payment, type Snapshot } from '@/lib/model';
import { save, signIn, signOut } from './actions';
import DateField from './date-field';
import GameCalendar from './game-calendar';
import PlayerHistory, { GuestNames } from './player-history';
import { downloadBalanceImage } from '@/lib/balance-image';

const sections = [
  {id:'games',name:'משחקים',icon:CalendarDays},
  {id:'players',name:'שחקנים',icon:Users},
  {id:'money',name:'תשלומים',icon:Wallet},
] as const;
type Section = typeof sections[number]['id'];
type Editor = {type:'player'; id?:string} | {type:'payment'; item?:Payment; playerId?:string} | {type:'expense'; item?:Expense};

export default function Dashboard({initial,initialSection,canEdit,previewLabel,viewKey}:{initial:Snapshot;initialSection:Section;canEdit:boolean;previewLabel?:string;viewKey?:string}) {
  const [state,setState] = useState(initial);
  const data = state.league;
  const [section,setSection] = useState(initialSection);
  const [date,setDate] = useState(() => canEdit ? wednesday() : initial.league.games.map(game=>game.date).sort().at(-1) ?? wednesday());
  const [{attendance,guestOnly},setRoster] = useState(()=>{
    const game = initial.league.games.find(game=>game.date===date);
    return {attendance:game?.attendance ?? {},guestOnly:game?.guestOnly ?? []};
  });
  const [guestNames,setGuestNames] = useState<Record<string,string[]>>(() => initial.league.games.find(game => game.date === date)?.guestNames ?? {});
  const [query,setQuery] = useState('');
  const [presentOnly,setPresentOnly] = useState(false);
  const [needsTopUp,setNeedsTopUp] = useState(false);
  const [showArchive,setShowArchive] = useState(false);
  const [selected,setSelected] = useState('');
  const [month,setMonth] = useState('');
  const [editor,setEditor] = useState<Editor>();
  const [category,setCategory] = useState<Expense['category']>('field');
  const [message,setMessage] = useState('');
  const [error,setError] = useState(false);
  const [busy,setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [message]);
  useEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal();
    if (!editor && dialog.current?.open) dialog.current.close();
  },[editor]);
  const player = data.players.find(item => item.id === selected);
  const stats = player ? playerStats(data,player.id) : undefined;
  const guestsWithoutHost = guestOnly.filter(id=>Boolean(attendance[id]));
  const present = Object.keys(attendance).length-guestsWithoutHost.length;
  const guests = Object.values(attendance).reduce((sum,count) => sum+count,0);
  const receipts = total(data.payments.map(item => item.amount));
  const expenses = total(data.expenses.map(item => item.amount));
  const activePlayers = data.players.filter(item => !item.archived);
  const filteredPlayers = data.players.filter(item => item.name.includes(query.trim()));
  const listedPlayers = filteredPlayers.filter(item => Boolean(item.archived) === showArchive && (!needsTopUp || playerStats(data,item.id).balance<rate));
  const saved = data.games.find(game => game.date === date);
  const noGameNote = data.noGameNotes?.[date];
  const gamePlayers = filteredPlayers.filter(item => canEdit && !presentOnly ? !item.archived || Object.hasOwn(saved?.attendance ?? {},item.id) : Object.hasOwn(attendance,item.id));
  const namesToSave = Object.fromEntries(Object.entries(attendance).flatMap(([id,count])=>{
    const names = (guestNames[id] ?? []).slice(0,count).map(name=>name.trim());
    return names.some(Boolean) ? [[id,names]] : [];
  }));
  const dirty = JSON.stringify(guestsWithoutHost) !== JSON.stringify(saved?.guestOnly ?? []) || JSON.stringify(Object.entries(namesToSave).sort()) !== JSON.stringify(Object.entries(saved?.guestNames ?? {}).sort()) ||
    JSON.stringify(Object.entries(attendance).sort()) !== JSON.stringify(Object.entries(saved?.attendance ?? {}).sort());
  const recent = [...data.games].sort((a,b) => b.date.localeCompare(a.date));
  const monthPayments = data.payments.filter(item => !month || item.date.startsWith(month));
  const monthExpenses = data.expenses.filter(item => !month || item.date.startsWith(month));
  const rows = [
    ...monthPayments.map(item => ({id:item.id,date:item.date,amount:item.amount,name:data.players.find(player => player.id === item.playerId)?.name ?? item.sourceName ?? 'תשלום ללא שיוך',label:item.playerId ? 'טעינת כרטיסייה' : 'תשלום ללא שיוך',editor:{type:'payment',item} as Editor})),
    ...monthExpenses.map(item => ({id:item.id,date:item.date,amount:-item.amount,name:item.category==='credit' ? data.players.find(player=>player.id===item.playerId)?.name ?? item.name : item.name,label:categories[item.category]+(item.month?' · '+item.month:''),editor:{type:'expense',item} as Editor})),
  ].sort((a,b) => b.date.localeCompare(a.date));
  const changeSection = (next:Section) => {setSection(next);setQuery('');setSelected('');};
  const changeDate = (next:string) => {
    if (!next || next === date) return;
    if (dirty && !window.confirm('לעבור תאריך ולוותר על השינויים במשחק הנוכחי?')) return false;
    setDate(next);
    const game = data.games.find(game => game.date === next);
    setRoster({attendance:game?.attendance ?? {},guestOnly:game?.guestOnly ?? []});
    setGuestNames(game?.guestNames ?? {});
  };
  function toggle(id:string) {
    setRoster(current => {
      const guests = current.attendance[id];
      if (current.guestOnly.includes(id)) {
        return {...current,guestOnly:current.guestOnly.filter(playerId=>playerId!==id)};
      }
      if (guests>0) return {...current,guestOnly:[...current.guestOnly,id]};
      const attendance = {...current.attendance};
      if (Object.hasOwn(attendance,id)) delete attendance[id];
      else attendance[id] = 0;
      return {...current,attendance};
    });
  }
  function adjustGuests(id:string, adjustment:number) {
    setRoster(current => {
      const exists = Object.hasOwn(current.attendance,id);
      const count = Math.max(0,Math.min(99,(current.attendance[id] ?? 0)+adjustment));
      const attendance = {...current.attendance,[id]:count};
      const onlyGuests = !exists || current.guestOnly.includes(id);
      if (!onlyGuests) return {...current,attendance};
      const guestOnly = current.guestOnly.filter(playerId=>playerId!==id);
      if (count) guestOnly.push(id);
      else delete attendance[id];
      return {attendance,guestOnly};
    });
  }
  function openEditor(next: Editor) {
    setMessage('');setError(false);
    setCategory(next.type === 'expense' ? next.item?.category ?? 'field' : 'field');
    setEditor(next);
  }
  async function commit(change:Change,success:string) {
    setBusy(true);setMessage('');setError(false);
    try {
      const result = await save(change,state.revision);
      if (result.state) {setState(result.state);if (change.type==='game') {setGuestNames(change.game.guestNames ?? {});setRoster({attendance:change.game.attendance,guestOnly:change.game.guestOnly ?? []});}if (change.type==='archive-player') setSelected('');setEditor(undefined);setMessage(success);}
      else {setMessage(result.error ?? 'השמירה נכשלה');setError(true);}
    } catch {setMessage('השמירה נכשלה');setError(true);}
    finally {setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const form = new FormData(event.currentTarget);
    const value = (key:string) => String(form.get(key) ?? '');
    if (editor.type === 'player') void commit({type:'player',player:{id:editor.id ?? crypto.randomUUID(),name:value('name')}},'השחקן נשמר');
    if (editor.type === 'payment') void commit({type:'payment',payment:{id:editor.item?.id ?? crypto.randomUUID(),playerId:value('player'),date:value('date'),amount:Number(value('amount'))}},'הטעינה נשמרה');
    if (editor.type === 'expense') void commit({type:'expense',expense:{id:editor.item?.id ?? crypto.randomUUID(),name:value('name').trim() || (category==='credit' ? categories.credit : ''),category,playerId:category==='credit'?value('player'):undefined,date:value('date'),amount:Number(value('amount')),month:category==='field'?value('month'):''}},category==='credit'?'הזיכוי נשמר':'ההוצאה נשמרה');
  }
  async function exportBalances() {
    setError(false);
    try {
      await downloadBalanceImage(data);
      setMessage('תמונת היתרות מוכנה לשיתוף');
    } catch {
      setError(true);
      setMessage('הורדת תמונת היתרות נכשלה');
    }
  }
  async function copyView() {
    try {
      await navigator.clipboard.writeText(new URL('/?view='+encodeURIComponent(viewKey!),location.origin).href);
      setError(false);setMessage('קישור הצפייה הועתק');
    } catch {setError(true);setMessage('לא ניתן להעתיק את הקישור');}
  }
  return <>
    <header className="topbar"><div className="shell header-inner">
      <a className="brand" href="#" onClick={event=>{event.preventDefault();changeSection('games');}}><span className="logo"><span aria-hidden="true" className="football-icon">⚽</span></span><span>כדורגל ברביעי</span></a>
      <nav className="site-nav" aria-label="ניווט ראשי">{sections.map(({id,name,icon:Icon}) => <button key={id} className={section===id?'nav-active':''} aria-current={section===id?'page':undefined} onClick={()=>changeSection(id)}><Icon size={18} aria-hidden="true"/><span>{name}</span></button>)}</nav>
      <div className="access">{previewLabel && <span className="mode">{previewLabel}</span>}{canEdit ? <>
        {viewKey && <button title="העתקת קישור צפייה" aria-label="העתקת קישור צפייה" className="icon-button" onClick={copyView}><Link2 size={18}/></button>}
        <form action={signOut}><button className="login" title="יציאה מניהול"><LogOut size={16} aria-hidden="true"/>יציאה מניהול</button></form>
      </> : <form action={signIn}><button className="login"><LockKeyhole size={16} aria-hidden="true"/>כניסת מנהל</button></form>}</div>
    </div></header>

    <main className="shell dashboard-main" data-section={section}>
      <h1 className="sr-only">כדורגל ברביעי</h1>
      {message && <div className={error?'notice error':'notice'} role={error?'alert':'status'}>{message}<button className="icon-button" aria-label="סגירה" onClick={()=>setMessage('')}><X size={16}/></button></div>}

      {section==='games' && <div className="game-layout">
        <section className="panel attendance">
          <div className="panel-heading"><div><div className="section-mark"><ClipboardList size={18}/></div><h2>{noGameNote?'לא התקיים משחק':canEdit?'רישום נוכחות':'נוכחות במשחק'}</h2>{!noGameNote && <p>{canEdit?'סמנו מי הגיע. אפשר להוסיף פלוסים גם בלי לסמן הגעה.':'בחרו תאריך כדי לראות מי הגיע למשחק.'}</p>}</div>
            <GameCalendar value={date} savedDates={data.games.map(game=>game.date)} noGameDates={Object.keys(data.noGameNotes ?? {})} disabled={busy} onSelect={changeDate}/></div>
          {noGameNote && <p className="no-game-note">{noGameNote}</p>}
          {canEdit && !saved && isWednesday(date) && <details className="no-game-editor" key={JSON.stringify([date,noGameNote])}>
            <summary>{noGameNote?'עריכת ההערה':'סימון יום ללא משחק'}</summary>
            <form className="edit-form" onSubmit={event=>{
              event.preventDefault();
              if (!busy && !dirty) {
                const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
                void commit({type:'no-game',date,note},'ההערה נשמרה');
              }
            }}>
              <label>למה לא התקיים משחק?<textarea name="note" rows={2} required maxLength={300} defaultValue={noGameNote} placeholder="למשל, חג או לא היו מספיק שחקנים"/></label>
              {dirty && <p>כדי לסמן את היום כיום ללא משחק, יש לבטל את סימוני הנוכחות שטרם נשמרו.</p>}
              <div className="button-group"><button className="primary" disabled={busy || dirty}>שמירת הערה</button>
                {noGameNote && <button type="button" className="text-button" disabled={busy} onClick={()=>void commit({type:'no-game',date,note:null},'ההערה הוסרה')}>הסרת הערה</button>}
              </div>
            </form>
          </details>}
          {!noGameNote && <>
          <div className="roster-tools"><label className="search"><Search size={17}/><input placeholder="חיפוש שחקן..." value={query} onChange={event=>setQuery(event.target.value)}/></label>{canEdit && <button className="secondary filter-toggle" aria-pressed={presentOnly} onClick={()=>setPresentOnly(!presentOnly)}>הגיעו ופלוסים</button>}<span>{present} הגיעו · {guests} פלוסים</span></div>
          <div className="roster-heading"><span>שחקן</span><span>פלוסים</span><span>עלות במשחק</span></div>
          <div className="roster">
            {gamePlayers.map((item,index) => {
              const playing = Object.hasOwn(attendance,item.id);
              const guestWithoutHost = guestsWithoutHost.includes(item.id);
              const attended = playing && !guestWithoutHost;
              const cost = playing ? gameCost({date,attendance,guestOnly:guestsWithoutHost},item.id) : 0;
              return <div className={playing?'player-row playing':'player-row'} key={item.id}>
                <button className="player-pick" disabled={!canEdit || busy} aria-pressed={attended} onClick={()=>toggle(item.id)}>
                  {canEdit && <span className="check">{attended && <Check size={15}/>}</span>}
                  <span aria-hidden="true" className={'avatar avatar-'+index%4}>{item.name.split(' ').slice(0,2).map(word=>word[0]).join('')}</span><span>{item.name}{guestWithoutHost && <small className="guest-name-list">אורחים בלבד</small>}</span>
                </button>
                {canEdit ? <div className="guest-controls"><button aria-label={'הפחתת פלוס עבור '+item.name} disabled={!attendance[item.id] || busy} onClick={()=>adjustGuests(item.id,-1)}><Minus size={14}/></button><span title="מספר פלוסים">{attendance[item.id] ?? 0}</span><button aria-label={'הוספת פלוס עבור '+item.name} disabled={attendance[item.id]>=99 || busy} onClick={()=>adjustGuests(item.id,1)}><Plus size={14}/></button></div> : playing ? <span className="muted">{attendance[item.id]} פלוסים</span> : null}
                <span className="row-cost" dir="ltr">{playing?money(cost):'—'}</span>
                {playing && attendance[item.id]>0 && (canEdit
                  ? <div className="guest-names">{Array.from({length:attendance[item.id]},(_,index)=><input
                      key={index} aria-label={`שם פלוס ${index+1} עבור ${item.name}`}
                      placeholder={`שם פלוס ${index+1}`} maxLength={100} disabled={busy}
                      value={guestNames[item.id]?.[index] ?? ''}
                      onChange={event=>{
                        const value=event.target.value;
                        setGuestNames(current=>{
                          const names=Array.from({length:attendance[item.id]},(_,i)=>i===index?value:current[item.id]?.[i] ?? '');
                          return {...current,[item.id]:names};
                        });
                      }}
                    />)}</div>
                  : <GuestNames count={attendance[item.id]} names={saved?.guestNames?.[item.id]}/>)}
              </div>;
            })}
            {!gamePlayers.length && <p className="empty">{query?'לא נמצאו שחקנים תואמים.':presentOnly?'אין נוכחות מסומנת למשחק הזה.':canEdit?'אפשר להוסיף שחקנים במסך שחקנים.':'אין נוכחות רשומה לתאריך הזה.'}</p>}
          </div>
          {canEdit && <div className="save-bar"><span>{dirty?'יש שינויים לשמירה':saved?'הנוכחות נשמרה':'טרם נשמרה נוכחות'}</span><button className="primary" disabled={busy || (!dirty && Boolean(saved)) || (!saved && !present && !guests)} onClick={()=>commit({type:'game',game:{date,attendance,guestOnly:guestsWithoutHost,guestNames:namesToSave}},'הנוכחות נשמרה')}><Check size={17}/>{busy?'שומר…':'שמירת נוכחות'}</button></div>}
          </>}
        </section>
        <aside className="side">
          {!noGameNote && <section className="panel summary"><div className="summary-heading"><div className="section-mark"><CircleDollarSign size={19}/></div><h2>סיכום משחק</h2><p>{shortDate(date)}</p></div>
            <dl><div><dt>שחקנים</dt><dd>{present}</dd></div><div><dt>פלוסים</dt><dd>{guests}</dd></div><div><dt>סך משתתפים</dt><dd>{present+guests}</dd></div><div><dt>עלות למשתתף</dt><dd>{money(rate)}</dd></div></dl>
            <div className="summary-total"><span>סך חיוב כרטיסיות</span><b>{money((present+guests)*rate)}</b></div>
          </section>}
          <section className="panel history"><div className="section-mark"><CalendarDays size={18}/></div><div className="dashboard-heading"><h2>משחקים קודמים</h2><span className="section-count">{data.games.length} משחקים</span></div>
            <div className="history-list">
            {recent.length ? recent.map(game=><button key={game.date} className={game.date===date?'current-game':''} aria-current={game.date===date?'date':undefined} disabled={busy} onClick={()=>changeDate(game.date)}>
              <span className="history-game-heading"><span>{shortDate(game.date)} · {game.date.slice(0,4)}</span><small>{Object.values(game.attendance).reduce((sum,guests)=>sum+guests+1,0)-(game.guestOnly?.length ?? 0)} משתתפים</small></span>
              <ChevronLeft size={15} aria-hidden="true"/>
            </button>) : <p>אין משחקים שמורים.</p>}
            </div>
          </section>
        </aside>
      </div>}

      {section==='players' && <section className={`panel table-panel${player ? '' : ' list-panel'}`}>
        <div className="panel-heading"><div><div className="section-mark"><Users size={18}/></div><div className="dashboard-heading"><h2>{player?.name ?? (showArchive ? 'ארכיון שחקנים' : 'שחקנים')}</h2>{!player && <span className="section-count">{showArchive ? data.players.length-activePlayers.length : activePlayers.length} שחקנים</span>}</div><p>{player?.archived?'שחקן בארכיון · היסטוריית הגעה וטעינות':player?'היסטוריית הגעה וטעינות':'יתרות הכרטיסיות והיסטוריית השחקנים'}</p></div>
          {canEdit && <div className="button-group">{player && <>
            <button className="secondary" onClick={()=>openEditor({type:'player',id:player.id})}>עריכת שם</button>
            <button className="secondary" disabled={busy} onClick={()=>{
              if (player.archived || window.confirm('להסיר את השחקן מרשימת הנוכחות? ההיסטוריה והיתרה יישמרו.')) {
                void commit({type:'archive-player',id:player.id,archived:!player.archived},player.archived?'השחקן הוחזר לרשימה':'השחקן הועבר לארכיון');
              }
            }}>{player.archived?'החזרה לקבוצה':'הסרה מהקבוצה'}</button>
          </>}<button className="primary" onClick={()=>openEditor(player?{type:'payment',playerId:player.id}:{type:'player'})}><Plus size={16}/>{player?'טעינה':'שחקן חדש'}</button></div>}</div>
        {player && stats ? <>
          <button className="text-button" onClick={()=>setSelected('')}><ArrowLeft size={16}/>{showArchive?'חזרה לארכיון':'כל השחקנים'}</button>
          <div className="metrics player-metrics"><Metric icon={Wallet} label="יתרה" value={money(stats.balance)} tone="mint"/><Metric icon={CircleDollarSign} label="סך טעינות" value={money(stats.paid)} tone="blue"/><Metric icon={CalendarDays} label="הגעות" value={stats.appearances} tone="lavender"/></div>
          <PlayerHistory playerId={player.id} stats={stats} onEdit={canEdit ? openEditor : undefined}/>
        </> : <>
          <div className="player-table-tools">
            <label className="search"><Search size={17}/><input placeholder="חיפוש שחקן..." value={query} onChange={event=>setQuery(event.target.value)}/></label>
            <button className="secondary filter-toggle" aria-pressed={needsTopUp} onClick={()=>setNeedsTopUp(!needsTopUp)}>צריך טעינה</button>
            {canEdit && <div className="button-group">
              <button className="secondary" onClick={()=>{setShowArchive(!showArchive);setQuery('');}}>{showArchive?'שחקנים פעילים':'הצגת ארכיון'}</button>
              <button className="secondary" onClick={exportBalances} disabled={!activePlayers.length}><Download size={17}/>הורדת תמונת יתרות</button>
            </div>}
          </div>
          <div className="table-scroll list-scroll" tabIndex={0} role="region" aria-label="רשימת שחקנים"><table className="data-table player-table" aria-label="טבלת שחקנים">
            <thead><tr><th scope="col">שם</th><th scope="col" className="numeric">יתרה</th><th scope="col" className="numeric">סך טעינות</th><th scope="col" className="numeric">הגעות</th></tr></thead>
            <tbody>{listedPlayers.map((item,index)=>{
              const info=playerStats(data,item.id);
              return <tr key={item.id}>
                <th scope="row"><button className="table-player" onClick={()=>setSelected(item.id)}><span aria-hidden="true" className={'avatar avatar-'+index%4}>{item.name.split(' ').slice(0,2).map(word=>word[0]).join('')}</span><span>{item.name}{item.archived && <small className="archived-label">בארכיון</small>}</span><ChevronLeft aria-hidden="true" size={14}/></button></th>
                <td className="numeric"><bdi className={'balance-pill '+(info.balance<0?'negative':info.balance>0?'positive':'muted')}>{money(info.balance)}</bdi></td>
                <td className="numeric"><bdi>{money(info.paid)}</bdi></td>
                <td className="numeric">{info.appearances}</td>
              </tr>;
            })}</tbody>
          </table></div>
          {!listedPlayers.length && <p className="empty">{showArchive && !query ? 'אין שחקנים בארכיון.' : 'אין שחקנים להצגה.'}</p>}
        </>}
      </section>}

      {section==='money' && <section className="panel table-panel list-panel">
        <div className="panel-heading"><div><div className="section-mark"><Wallet size={18}/></div><h2>תשלומים ומאזן</h2><p>טעינות הכרטיסיות והוצאות הקבוצה</p></div>
          {canEdit && <div className="button-group"><button className="secondary" onClick={()=>openEditor({type:'expense'})}><Plus size={16}/>הוספת הוצאה</button><button className="primary" onClick={()=>openEditor({type:'payment'})} disabled={!data.players.length}><Plus size={16}/>הוספת טעינה</button></div>}</div>
        <div className="metrics money-metrics"><Metric icon={Wallet} label="יתרת הקופה" value={money(total([receipts,-expenses]))} tone="mint"/><Metric icon={ArrowDownLeft} label="סך תקבולים" value={money(receipts)} tone="blue"/><Metric icon={ArrowUpRight} label="סך הוצאות" value={money(expenses)} tone="lavender"/></div>
        <div className="roster-tools"><div className="button-group"><label className="date-field">חודש <input aria-label="סינון לפי חודש" type="month" value={month} onChange={event=>setMonth(event.target.value)}/></label>{month && <button className="text-button" onClick={()=>setMonth('')}>כל התקופה</button>}</div>
          {month && <span>תקבולים {money(total(monthPayments.map(item=>item.amount)))} · הוצאות {money(total(monthExpenses.map(item=>item.amount)))}</span>}</div>
        <div className="table-scroll list-scroll" tabIndex={0} role="region" aria-label="רשימת תשלומים והוצאות"><table className="data-table ledger-table" aria-label="טבלת תשלומים והוצאות">
          <thead><tr><th scope="col">תאריך</th><th scope="col">פעולה</th><th scope="col" className="ledger-category">סוג</th><th scope="col" className="numeric">סכום</th>{canEdit && <th scope="col" className="table-action"><span className="sr-only">עריכה</span></th>}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.id}>
            <td><time dateTime={row.date} className="ledger-date">{shortDate(row.date)} <span>{row.date.slice(0,4)}</span></time></td>
            <th scope="row"><span className="ledger-name">{row.name}</span><span className="ledger-category-mobile">{row.label}</span></th>
            <td className="ledger-category"><span className={'category-pill '+(row.amount<0?'expense-pill':'')}>{row.label}</span></td>
            <td className={'numeric ledger-amount '+(row.amount<0?'negative':'positive')}><bdi>{money(row.amount)}</bdi></td>
            {canEdit && <td className="table-action"><button className="text-button" aria-label={'עריכת תשלום או הוצאה: '+row.name} onClick={()=>openEditor(row.editor)}>עריכה</button></td>}
          </tr>)}</tbody>
        </table></div>
        {!rows.length && <p className="empty">אין פעולות להצגה.</p>}
      </section>}
      <footer>כדורגל ברביעי</footer>
    </main>

    <dialog ref={dialog} className="entry-dialog" aria-labelledby="entry-dialog-title" onClose={event=>{if(event.target===event.currentTarget)setEditor(undefined);}}>
      {editor && <form onSubmit={submit} className="edit-form">
        <div className="dialog-heading"><h2 id="entry-dialog-title">{editor.type==='player'?'פרטי שחקן':editor.type==='payment'?'טעינת כרטיסייה':'הוצאה'}</h2><button type="button" className="icon-button" aria-label="סגירה" onClick={()=>setEditor(undefined)}><X size={19}/></button></div>
        {error && message && <p role="alert" className="negative">{message}</p>}
        {editor.type==='player' && <label>שם<input required name="name" maxLength={100} defaultValue={data.players.find(item=>item.id===editor.id)?.name}/></label>}
        {editor.type==='payment' && <label>שחקן<select required name="player" defaultValue={editor.item?.playerId ?? editor.playerId ?? ''}><option value="" disabled>בחירת שחקן</option>{data.players.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        {editor.type==='expense' && <><label>סוג הוצאה<select value={category} onChange={event=>setCategory(event.target.value as Expense['category'])}>{Object.entries(categories).filter(([id])=>!['other','reimbursement'].includes(id) || editor.item?.category===id).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>{category==='credit' && <><label>שחקן<select required name="player" defaultValue={editor.item?.playerId ?? ''}><option value="" disabled>בחירת שחקן</option>{data.players.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><p className="muted">סכום הזיכוי יורד מהקופה ומיתרת השחקן.</p></>}
        <label>תיאור<input name="name" required={category!=='credit'} maxLength={150} defaultValue={editor.item?.name ?? ''} placeholder={categories[category]}/></label>{category==='field' && <label>חודש המגרש<input required name="month" type="month" defaultValue={editor.item?.month || today().slice(0,7)}/></label>}</>}
        {editor.type!=='player' && <div className="transaction-fields"><label>סכום בש״ח<input name="amount" required type="number" min=".01" max="1000000" step=".01" defaultValue={editor.item?.amount ?? (editor.type==='payment'?200:'')}/></label><DateField name="date" label="תאריך" value={editor.item?.date ?? today()}/></div>}
        <div className="dialog-footer"><button className="primary" disabled={busy}>שמירה</button>
          {editor.type!=='player' && editor.item && <button type="button" className="text-button negative" disabled={busy} onClick={()=>{if(window.confirm('למחוק את הרישום ולעדכן את היתרות?')) void commit({type:editor.type==='payment'?'remove-payment':'remove-expense',id:editor.item!.id},'הרישום נמחק');}}>מחיקה</button>}
        </div>
      </form>}
    </dialog>
  </>;
}

function Metric({icon:Icon,label,value,tone}:{icon:typeof Wallet;label:string;value:string|number;tone:string}) {
  return <div className="metric"><span className={'metric-icon '+tone}><Icon size={21}/></span><div><span>{label}</span><b dir="ltr">{value}</b></div></div>;
}
