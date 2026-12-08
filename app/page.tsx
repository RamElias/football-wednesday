import { LockKeyhole } from 'lucide-react';
import { admin, codeConfigured, demo, importedPreview, read, viewAllowed } from '@/lib/server';
import { signIn, signInWithCode } from './actions';
import Dashboard from './dashboard';

export const dynamic = 'force-dynamic';
export default async function Home({searchParams}:{searchParams:Promise<{view?:string; login?:string; section?:string}>}) {
  const params = await searchParams;
  const canEdit = await admin();
  if (!canEdit && (params.login === 'preview' || params.login === 'code' || params.login === 'invalid')) {
    return <main className="gate"><div className="panel">
      <h1>כניסת מנהל</h1>
      {params.login === 'invalid' && <p role="alert">קוד הכניסה שגוי.</p>}
      {codeConfigured ? <form action={signInWithCode} className="edit-form">
        <label>קוד כניסה<input name="code" type="password" required autoComplete="current-password"/></label>
        <button className="primary"><LockKeyhole size={16}/>כניסה לניהול</button>
      </form> : <p>קוד ניהול עדיין לא הוגדר באתר.</p>}
      <a href="/">חזרה לאתר</a>
    </div></main>;
  }
  if (!canEdit && !importedPreview && !viewAllowed(params.view)) {
    return <main className="gate"><div className="panel"><div className="brand"><span aria-hidden="true" className="football-icon">⚽</span>כדורגל ברביעי</div><h1>כדורגל ברביעי</h1><p>לצפייה בנתוני הקבוצה, פתחו את הקישור שקיבלתם בוואטסאפ.</p>
      <form action={signIn}><button className="primary"><LockKeyhole size={16}/>כניסת מנהל</button></form>
    </div></main>;
  }
  const initial = await read();
  if (!canEdit) {
    initial.league.payments = initial.league.payments.map(({id,playerId,date,amount}) => ({id,playerId,date,amount}));
  }
  const section = params.section === 'players' || params.section === 'money' ? params.section : 'games';
  return <Dashboard key={`${canEdit ? 'manager' : 'viewer'}-${section}`} initial={initial} initialSection={section} canEdit={canEdit} previewLabel={importedPreview ? 'תצוגה מקדימה · נתוני השיטס' : demo ? 'מצב הדגמה' : undefined} viewKey={canEdit && !demo ? process.env.VIEW_KEY : undefined}/>;
}
