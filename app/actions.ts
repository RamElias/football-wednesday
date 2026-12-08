'use server';

import { redirect } from 'next/navigation';
import { admin, endAdminSession, importedPreview, persist, read, startAdminSession, viewAllowed } from '@/lib/server';
import { categories, isWednesday, type Change } from '@/lib/model';

const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date+'T12:00:00Z').toJSON()?.slice(0,10) === date;
const validAmount = (amount: number) => Number.isFinite(amount) && amount > 0 && amount <= 1000000 && Number(amount.toFixed(2)) === amount;
function upsert<T>(items: T[], item: T, key: keyof T) {
  return [...items.filter(candidate => candidate[key] !== item[key]), item];
}
export async function save(change: Change, revision: number) {
  if (!(await admin())) return {error:'נדרשת הרשאת מנהל'};
  try {
    const state = await read();
    if (state.revision !== revision) return {error:'הנתונים השתנו. יש לרענן את הדף.'};
    const data = state.league;
    switch (change.type) {
      case 'game': {
        const {game} = change;
        if (data.noGameNotes?.[game.date]) throw new Error('יש להסיר את ההערה על ביטול המשחק לפני שמירת נוכחות');
        const existing = data.games.find(item => item.date === game.date);
        if (!validDate(game.date) || Object.entries(game.attendance).some(([id,guests]) =>
          !data.players.some(player => player.id === id && (!player.archived || Object.hasOwn(existing?.attendance ?? {},id))) || !Number.isInteger(guests) || guests < 0 || guests > 99)) throw new Error('יש לבדוק את התאריך ואת מספר הפלוסים');
        const guestOnly = [...new Set(game.guestOnly ?? [])];
        if (guestOnly.some(id=>!Object.hasOwn(game.attendance,id) || game.attendance[id] < 1)) {
          throw new Error('יש לבדוק את רישומי הפלוסים ללא הגעת שחקן');
        }
        const guestNames = Object.entries(game.guestNames ?? {});
        if (guestNames.some(([id,names]) => !Object.hasOwn(game.attendance,id) || !Array.isArray(names) ||
          names.length > game.attendance[id] || names.some(name => typeof name !== 'string' || name.trim().length > 100))) {
          throw new Error('יש לבדוק את שמות הפלוסים');
        }
        data.games = upsert(data.games,{
          date:game.date, attendance:game.attendance, guestOnly, guestNames:Object.fromEntries(guestNames.map(([id,names])=>[id,names.map(name=>name.trim())])),
        },'date');
        break;
      }
      case 'no-game': {
        const {date, note} = change;
        if (!validDate(date) || !isWednesday(date)) throw new Error('יש לבחור תאריך שחל ביום רביעי');
        if (data.games.some(game => game.date === date)) throw new Error('כבר שמור משחק בתאריך הזה');
        const notes = {...data.noGameNotes};
        if (note === null) delete notes[date];
        else {
          if (typeof note !== 'string' || !note.trim() || note.length > 300) throw new Error('יש להזין הערה באורך של עד 300 תווים');
          notes[date] = note.trim();
        }
        data.noGameNotes = notes;
        break;
      }
      case 'player': {
        const name = change.player.name.trim();
        if (!name || name.length > 100) throw new Error('יש להזין שם שחקן');
        const existing = data.players.find(player => player.id === change.player.id);
        data.players = existing ? data.players.map(player => player.id === existing.id ? {...player,name} : player) : [...data.players,{id:change.player.id,name}];
        break;
      }
      case 'archive-player':
        if (!data.players.some(player => player.id === change.id) || typeof change.archived !== 'boolean') throw new Error('יש לבחור שחקן קיים');
        data.players = data.players.map(player => player.id === change.id ? {...player,archived:change.archived} : player);
        break;
      case 'payment': {
        const {payment} = change;
        if (!validAmount(payment.amount) || !validDate(payment.date) || !data.players.some(player => player.id === payment.playerId)) throw new Error('יש לבדוק את פרטי הטעינה');
        data.payments = upsert(data.payments,payment,'id');
        break;
      }
      case 'expense': {
        const {expense} = change;
        if (!validAmount(expense.amount) || !validDate(expense.date) || !Object.hasOwn(categories,expense.category) ||
          (expense.category==='credit' && !data.players.some(player=>player.id===expense.playerId)) ||
          ((expense.category==='other' || expense.category==='reimbursement') && !data.expenses.some(item=>item.id===expense.id && item.category===expense.category)) ||
          !expense.name.trim() || expense.name.length > 150 || (expense.category === 'field' && !validDate(expense.month+'-01'))) throw new Error('יש לבדוק את פרטי ההוצאה');
        data.expenses = upsert(data.expenses,{...expense,name:expense.name.trim(),playerId:expense.category==='credit'?expense.playerId:undefined},'id');
        break;
      }
      case 'remove-payment':
        data.payments = data.payments.filter(item => item.id !== change.id);
        break;
      case 'remove-expense':
        data.expenses = data.expenses.filter(item => item.id !== change.id);
        break;
    }
    return {state:await persist(state)};
  } catch (error) {
    return {error:error instanceof Error ? error.message : 'שמירה נכשלה'};
  }
}
export async function signIn() {
  redirect('/?login=code');
}
export async function signInWithCode(form:FormData) {
  if (!(await startAdminSession(form.get('code')))) redirect('/?login=invalid');
  redirect('/');
}
export async function signOut() {
  const viewKey = await admin() && !importedPreview ? process.env.VIEW_KEY : undefined;
  await endAdminSession();
  redirect(viewKey && viewAllowed(viewKey) ? '/?view='+encodeURIComponent(viewKey) : '/');
}
