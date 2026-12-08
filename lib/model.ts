export type Player = { id: string; name: string; archived?: boolean };
export type Game = { date: string; attendance: Record<string, number>; guestNames?: Record<string, string[]>; guestOnly?: string[] };
export type Payment = { id: string; playerId: string | null; date: string; amount: number; sourceName?: string };
export type Expense = { id: string; category: 'field' | 'equipment' | 'reimbursement' | 'credit' | 'other'; name: string; date: string; amount: number; month: string; playerId?: string };
export type League = { players: Player[]; games: Game[]; payments: Payment[]; expenses: Expense[]; noGameNotes?: Record<string, string> };
export type Snapshot = { revision: number; league: League };
export type Change =
  | { type: 'game'; game: Game }
  | { type: 'no-game'; date: string; note: string | null }
  | { type: 'player'; player: Player }
  | { type: 'archive-player'; id: string; archived: boolean }
  | { type: 'payment'; payment: Payment }
  | { type: 'expense'; expense: Expense }
  | { type: 'remove-payment' | 'remove-expense'; id: string };

export const empty: League = { players: [], games: [], payments: [], expenses: [] };
export const categories = { field: 'תשלום על המגרש', equipment: 'ציוד', reimbursement: 'החזר לחבר קבוצה', credit:'זיכוי לשחקן', other: 'אחר' };
export const rate = 25;
export const isWednesday = (date: string) => new Date(date + 'T12:00:00Z').getUTCDay() === 3;
export const money = (amount: number) => new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount);
export const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Jerusalem', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
export function wednesday() {
  const date = new Date(today() + 'T12:00:00Z');
  const day = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() + 3 - day);
  return date.toISOString().slice(0, 10);
}
export const shortDate = (date: string) => new Intl.DateTimeFormat('he-IL', {day:'numeric', month:'short', timeZone:'UTC'}).format(new Date(date + 'T12:00:00Z'));
export const total = (amounts: number[]) => amounts.reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;
export const gameCost = (game: Game, id: string) => (game.attendance[id] + (game.guestOnly?.includes(id) ? 0 : 1)) * rate;
export function playerStats(data: League, id: string) {
  const games = data.games.filter(game => Object.hasOwn(game.attendance, id));
  const payments = data.payments.filter(payment => payment.playerId === id);
  const paid = total(payments.map(payment => payment.amount));
  const credits = data.expenses.filter(expense=>expense.category==='credit' && expense.playerId===id);
  return { games, payments, credits, paid, appearances:games.filter(game=>!game.guestOnly?.includes(id)).length, balance:total([paid,-total(credits.map(expense=>expense.amount)),-total(games.map(game=>gameCost(game,id)))]) };
}

export function normalizeCredits(snapshot: Snapshot): Snapshot {
  const {league} = snapshot;
  const legacy = league.payments.filter(payment=>payment.amount<0 && payment.playerId);
  if (!legacy.length) return snapshot;
  const payments = league.payments.filter(payment=>!legacy.includes(payment));
  const expenses: Expense[] = [...league.expenses,...legacy.map(payment=>({
    id:payment.id, category:'credit' as const, amount:-payment.amount, date:payment.date,
    month:'', name:categories.credit, playerId:payment.playerId!,
  }))];
  return {...snapshot,league:{...league,payments,expenses}};
}
