import { type League, wednesday } from './model';

const names = ['אורי לוי', 'דניאל כהן', 'יונתן ברק', 'נועם רז', 'איתי גורן', 'רועי גל', 'עידו ארבל', 'עומר שלו', 'אלון שחר', 'גיא פלד', 'יובל רם', 'נדב דרור'];
const previous = new Date(wednesday() + 'T12:00:00Z');
previous.setUTCDate(previous.getUTCDate() - 7);
const date = previous.toISOString().slice(0, 10);
export const demoLeague: League = {
  players: names.map((name, index) => ({ id: String(index + 1), name })),
  games: [{ date, attendance: {'1':1,'2':0,'3':2,'4':0,'5':1,'6':0,'8':0,'9':0,'11':0,'12':0} }],
  payments: names.flatMap((_, index) => index === 2 ? [] : [{id: 'demo-payment-'+index, playerId: String(index + 1), date, amount: 200}]),
  expenses: [{id:'demo-field',category:'field',name:'תשלום למגרש',date,month:date.slice(0,7),amount:1800}],
};
