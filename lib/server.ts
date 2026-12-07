import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { empty, normalizeCredits, type Snapshot } from './model';
import { demoLeague } from './demo';

export const importedPreview = process.env.FOOTBALL_IMPORTED_PREVIEW === '1';
export const demo = importedPreview || process.env.FOOTBALL_DEMO === '1';
export const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
const file = importedPreview ? '.data/football-preview.json' : '.data/football-demo.json';

const adminCookie = 'football-preview-admin';
const adminCode = process.env.ADMIN_CODE ?? (importedPreview ? process.env.PREVIEW_ADMIN_CODE : undefined);
export const codeConfigured = Boolean(adminCode && adminCode.length >= 24);
const sessionLifetime = 12 * 60 * 60;
function equals(expected: string, value: string) {
  const a = Buffer.from(expected);
  const b = Buffer.from(value);
  return a.length === b.length && timingSafeEqual(a, b);
}
function sessionSignature(code: string, expires: string) {
  return createHmac('sha256',code).update('football-preview-admin:'+expires).digest('hex');
}
export async function startAdminSession(value: FormDataEntryValue | null) {
  if (!adminCode || !codeConfigured || typeof value !== 'string' || !equals(adminCode,value.trim())) return false;
  const expires = String(Date.now() + sessionLifetime * 1000);
  (await cookies()).set(adminCookie,expires+'.'+sessionSignature(adminCode,expires),{
    httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:sessionLifetime,
  });
  return true;
}
export async function endAdminSession() {
  (await cookies()).delete(adminCookie);
}
export async function admin() {
  if (demo && !importedPreview) return true;
  const token = (await cookies()).get(adminCookie)?.value;
  if (!adminCode || !codeConfigured || !token) return false;
  const [expires,signature] = token.split('.');
  return Boolean(signature && Number(expires) > Date.now() && equals(sessionSignature(adminCode,expires),signature));
}
export function viewAllowed(key?: string) {
  const expected = process.env.VIEW_KEY;
  if (!expected || !key || expected.length < 32) return false;
  return equals(expected,key);
}
function database() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {auth:{persistSession:false,autoRefreshToken:false}});
}
export async function read(): Promise<Snapshot> {
  if (demo) {
    try { return normalizeCredits(JSON.parse(await readFile(file, 'utf8'))); }
    catch (error) {
      if (importedPreview || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return {revision:0,league:demoLeague};
    }
  }
  if (!configured) return {revision:0,league:empty};
  const {data,error} = await database().from('league').select('revision,league').eq('id',1).single();
  if (error) throw new Error('טעינת הנתונים נכשלה');
  return normalizeCredits(data);
}
let pending: Promise<unknown> = Promise.resolve();
export async function persist(snapshot: Snapshot) {
  const next = {...snapshot,revision:snapshot.revision+1};
  if (demo) {
    const save = pending.then(async () => {
      if ((await read()).revision !== snapshot.revision) throw new Error('הנתונים השתנו. יש לרענן את הדף.');
      await mkdir('.data',{recursive:true});
      await writeFile(file+'.tmp',JSON.stringify(next),{mode:0o600});
      await rename(file+'.tmp',file);
    });
    pending = save.catch(() => {});
    await save;
    return next;
  }
  const {data,error} = await database().from('league').update(next).eq('id',1).eq('revision',snapshot.revision).select('revision').maybeSingle();
  if (error) throw new Error('השמירה נכשלה');
  if (!data) throw new Error('הנתונים השתנו. יש לרענן את הדף.');
  return next;
}
