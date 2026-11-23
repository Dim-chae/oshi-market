import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { managementQuery } from './supabase-management.mjs';
const migrations = [
 ['061_beta_phone_verification.sql', "to_regclass('public.phone_verifications') is not null", "to_regprocedure('public.finish_phone_challenge(uuid,text)') is not null and to_regprocedure('public.my_phone_verified()') is not null and (select count(*)=3 from pg_trigger where tgname in ('beta_phone_order','beta_phone_listing','beta_phone_bank') and not tgisinternal)"],
 ['062_beta_depositor_name.sql', "to_regprocedure('public.report_direct_payment(uuid,text,text,text)') is not null", "to_regprocedure('public.report_direct_payment(uuid)') is null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='depositor_name')"],
 ["063_trader_report_suspensions.sql", "to_regclass('public.trader_reports') is not null", "to_regprocedure('public.review_trader_report(uuid,text,text)') is not null and (select count(*)=3 from pg_trigger where tgname in ('trade_suspension_order','trade_suspension_listing','trade_suspension_bank') and not tgisinternal)"],
 ['064_phone_withdrawal_access.sql', "exists(select 1 from pg_policy where polrelid=to_regclass('public.phone_verifications') and polname='withdrawal_access')", "(select count(*)=3 from pg_policy where polname='withdrawal_access' and not polpermissive and polrelid in (to_regclass('public.phone_verifications'),to_regclass('public.phone_challenges'),to_regclass('public.phone_send_limits')))"],
];
export async function setupBetaPhone(env, request = fetch) {
 if (!env.SUPABASE_ACCESS_TOKEN) throw Error('SUPABASE_ACCESS_TOKEN required for beta schema setup');
 const query = sql => managementQuery(env.SUPABASE_ACCESS_TOKEN, sql, false, request);
 for (const [file, check, complete] of migrations) {
  const inspect = `select ${check} as applied, (${complete}) as complete`;
  const state = (await query(inspect))?.[0];
  if (state?.applied === true) {
   if (state.complete !== true) throw Error(`Partial beta schema: ${file}`);
   continue;
  }
  if (state?.applied !== false) throw Error('Unexpected schema state');
  await query(readFileSync(new URL(`../supabase/${file}`, import.meta.url), 'utf8'));
  const verified = (await query(inspect))?.[0];
  if (verified?.applied !== true || verified.complete !== true) throw Error('Beta schema verification failed');
 }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
 try { await setupBetaPhone(process.env); console.log('Beta phone and depositor schema ready'); }
 catch(error) { console.error(error.message); process.exitCode = 1; }
}
