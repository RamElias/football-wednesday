import { CalendarDays, Pencil, Wallet } from 'lucide-react';
import { gameCost, money, shortDate, type Expense, type Payment, type playerStats } from '@/lib/model';

type Entry = {type:'payment'; item:Payment} | {type:'expense'; item:Expense};

export default function PlayerHistory({playerId,stats,onEdit}:{
  playerId:string;
  stats:ReturnType<typeof playerStats>;
  onEdit?:(entry:Entry)=>void;
}) {
  const games = [...stats.games].sort((a,b)=>b.date.localeCompare(a.date));
  const movements:Entry[] = [
    ...stats.payments.map(item=>({type:'payment' as const,item})),
    ...stats.credits.map(item=>({type:'expense' as const,item})),
  ];
  movements.sort((a,b)=>b.item.date.localeCompare(a.item.date));

  return <div className="player-history">
    <section className="player-history-card" aria-labelledby="player-games-heading">
      <h3 id="player-games-heading"><CalendarDays size={18} aria-hidden="true"/>היסטוריית משחקים</h3>
      {games.length ? <div className="table-scroll"><table className="data-table player-history-games" aria-labelledby="player-games-heading">
        <thead><tr><th scope="col">תאריך</th><th scope="col">נוכחות</th><th scope="col" className="numeric">חיוב</th></tr></thead>
        <tbody>{games.map(game=>{
          const guestCount = game.attendance[playerId];
          const guestsOnly = game.guestOnly?.includes(playerId);
          return <tr key={game.date}>
            <th scope="row"><HistoryDate date={game.date}/></th>
            <td><span className={guestsOnly?'history-tag guest-only-tag':'history-tag'}>
              {guestsOnly?'אורחים בלבד':guestCount===0?'הגיע לבד':guestCount===1?'הגיע עם פלוס':'הגיע עם '+guestCount+' פלוסים'}
            </span>
            {guestsOnly && <span className="history-guest-count">{guestCount===1?'פלוס אחד':guestCount+' פלוסים'}</span>}
            <GuestNames count={guestCount} names={game.guestNames?.[playerId]}/></td>
            <td className="numeric history-amount"><bdi>{money(gameCost(game,playerId))}</bdi></td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="empty">אין משחקים רשומים.</p>}
    </section>

    <section className="player-history-card" aria-labelledby="player-movements-heading">
      <h3 id="player-movements-heading"><Wallet size={18} aria-hidden="true"/>טעינות וזיכויים</h3>
      {movements.length ? <div className="table-scroll"><table className="data-table player-history-movements" aria-labelledby="player-movements-heading">
        <thead><tr><th scope="col">תאריך</th><th scope="col">פעולה</th><th scope="col" className="numeric">סכום</th>{onEdit && <th scope="col" className="history-edit"><span className="sr-only">עריכה</span></th>}</tr></thead>
        <tbody>{movements.map(entry=>{
          const {item} = entry;
          const credit = entry.type==='expense';
          const label = credit?'זיכוי':'טעינה';
          return <tr key={entry.type+'-'+item.id}>
            <th scope="row"><HistoryDate date={item.date}/></th>
            <td><span className={credit?'history-tag credit-tag':'history-tag'}>{label}</span></td>
            <td className={'numeric history-amount '+(credit?'negative':'positive')}><bdi>{money(credit?-item.amount:item.amount)}</bdi></td>
            {onEdit && <td className="history-edit"><button className="icon-button" aria-label={'עריכת '+label+' מ־'+shortDate(item.date)} onClick={()=>onEdit(entry)}><Pencil size={14} aria-hidden="true"/></button></td>}
          </tr>;
        })}</tbody>
      </table></div> : <p className="empty">אין טעינות או זיכויים רשומים.</p>}
    </section>
  </div>;
}

function HistoryDate({date}:{date:string}) {
  return <time dateTime={date} className="history-date">{shortDate(date)}<span>{date.slice(0,4)}</span></time>;
}

export function GuestNames({count,names}:{count:number;names?:string[]}) {
  if (!count) return null;
  const visible = names?.filter(Boolean) ?? [];
  const missing = count-visible.length;
  const missingLabel = missing===1 ? 'שם פלוס אחד לא תועד' : missing>1 ? `שמות של ${missing} פלוסים לא תועדו` : '';
  return <span className="guest-name-list">{[...visible,missingLabel].filter(Boolean).join(' · ')}</span>;
}
