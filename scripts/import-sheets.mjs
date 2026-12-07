import { isDeepStrictEqual } from 'node:util';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  new Date(date + 'T12:00:00Z').toJSON()?.slice(0, 10) === date;
const sum = rows => rows.reduce((total, row) => total + Math.round(row.amount * 100), 0) / 100;

const collectionNames = ['players','games','payments','expenses'];
const args = process.argv.slice(2);
if (args[0] === '--snapshot') {
  await importSnapshot(args.slice(1));
} else {
  await importStaged(args);
}

async function importSnapshot([path,mode,...extra]) {
  if (!path || (mode && mode!=='--apply') || extra.length) {
    throw new Error('Usage: node scripts/import-sheets.mjs --snapshot SNAPSHOT_JSON [--apply]');
  }
  const snapshot = JSON.parse(await readFile(path,'utf8'));
  const league = snapshot.league;
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision<0 ||
      collectionNames.some(name=>!Array.isArray(league?.[name])) || !league.players.length) {
    throw new Error('Expected a populated league snapshot.');
  }
  const playerIds = new Set(league.players.map(player=>player.id));
  if (playerIds.size!==league.players.length ||
      new Set(league.games.map(game=>game.date)).size!==league.games.length ||
      league.games.some(game=>!validDate(game.date) || Object.entries(game.attendance).some(([id,guests])=>
        !playerIds.has(id) || !Number.isInteger(guests) || guests<0 || guests>99) ||
        new Set(game.guestOnly??[]).size!==(game.guestOnly??[]).length ||
        (game.guestOnly??[]).some(id=>!Object.hasOwn(game.attendance,id) || !game.attendance[id]) ||
        Object.entries(game.guestNames??{}).some(([id,names])=>!Object.hasOwn(game.attendance,id) ||
          !Array.isArray(names) || names.length>game.attendance[id] || names.some(name=>typeof name!=='string'))) ||
      [league.payments,league.expenses].some(rows=>new Set(rows.map(row=>row.id)).size!==rows.length ||
        rows.some(row=>!validDate(row.date) || !Number.isFinite(row.amount) || (row.playerId&&!playerIds.has(row.playerId)))) ||
      league.expenses.some(expense=>expense.amount<=0 || (expense.category==='credit' && !playerIds.has(expense.playerId)))) {
    throw new Error('The snapshot contains inconsistent records.');
  }
  console.log({
    revision:snapshot.revision,
    players:league.players.length, activePlayers:league.players.filter(player=>!player.archived).length,
    games:league.games.length, payments:league.payments.length, expenses:league.expenses.length,
    cash:sum([...league.payments,...league.expenses.map(expense=>({amount:-expense.amount}))]),
  });
  if (mode === '--apply') await applyImport(league);
}

async function importStaged(args) {
  const [stagedPath, decisionsPath, mode] = args;
  if (!stagedPath || !decisionsPath || (mode && mode !== '--apply')) {
    throw new Error('Usage: node scripts/import-sheets.mjs STAGED_JSON DECISIONS_JSON [--apply]');
  }

  const staged = JSON.parse(await readFile(stagedPath, 'utf8'));
  const decisions = JSON.parse(await readFile(decisionsPath, 'utf8'));
  const league = staged.league;
  for (const review of staged.review) {
    if (review.type !== 'payment') throw new Error('Resolve source row ' + review.sourceRow + ' in the staged file.');
    const decision = decisions.payments?.[review.sourceRow] ?? {};
    const payment = {...review.item, ...decision};
    if (!validDate(payment.date) || !league.players.some(player => player.id === payment.playerId)) {
      throw new Error('A verified date and player are needed for payment row ' + review.sourceRow);
    }
    if (payment.amount !== review.item.amount || payment.id !== review.item.id) throw new Error('Preserve the original payment amount and ID.');
    league.payments.push(payment);
  }

  const receipts = sum(league.payments);
  const expenses = sum(league.expenses);
  if (receipts !== staged.sourceTotals.receipts || Math.round((receipts - expenses)*100)/100 !== staged.sourceTotals.cash) {
    throw new Error('The cash totals differ from the source.');
  }
  const differences = league.players.flatMap(player => {
    const expected = staged.sourceBalances?.[player.id];
    if (typeof expected !== 'number') return [];
    const paid = sum(league.payments.filter(payment => payment.playerId === player.id));
    const charges = league.games.reduce((sum,game) => sum + (Object.hasOwn(game.attendance,player.id) ? 25*((game.guestOnly?.includes(player.id) ? 0 : 1)+game.attendance[player.id]) : 0), 0);
    const balance = Math.round((paid-charges)*100)/100;
    const allowed = decisions.balances?.[player.id];
    return balance !== expected && allowed !== balance ? [{playerId:player.id,expected,balance}] : [];
  });
  if (differences.length) {
    console.error(differences);
    throw new Error('Approve each calculated balance that differs from the sheet.');
  }
  console.log({players:league.players.length, games:league.games.length, payments:league.payments.length, expenses:league.expenses.length, receipts, cash:staged.sourceTotals.cash});
  if (mode === '--apply') await applyImport(league);
}

async function applyImport(league) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY before applying an import.');
  }
  const db = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const existing = await db.from('league').select('league,revision').eq('id',1).single();
  if (existing.error || existing.data.revision !== 0 || collectionNames.some(name=>!Array.isArray(existing.data.league?.[name]) || existing.data.league[name].length)) {
    throw new Error('Import requires a new, empty database at revision zero.');
  }
  const {data,error} = await db.from('league').update({league,revision:1}).eq('id',1).eq('revision',0).select('revision,league').maybeSingle();
  if (error || !data) throw new Error(error?.message ?? 'Import requires a new database at revision zero.');
  if (data.revision !== 1 || !isDeepStrictEqual(data.league,league)) throw new Error('Import response differs from the snapshot. Inspect the database before retrying.');
  console.log('Import applied and verified.');
}
