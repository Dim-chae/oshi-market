import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { managementQuery } from './supabase-management.mjs';

const source = readFileSync(new URL('../supabase/056_notification_options.sql', import.meta.url), 'utf8');
const body = source.match(/as \$\$([\s\S]*?)\$\$;/)?.[1];
if (!body) throw Error('Notification filter migration body missing');
export const notificationOptionsInspectSql = `select
 to_regclass('public.notification_preferences') is not null
 and exists(select 1 from pg_trigger where tgrelid=to_regclass('public.notifications') and tgname='optional_notification_filter'
   and tgfoid=to_regprocedure('public.filter_optional_notification()') and tgenabled='O') as prerequisites,
 (select count(*)::int from information_schema.columns where table_schema='public' and table_name='notification_preferences'
   and column_name in ('review_alerts','product_request_alerts','genre_request_alerts')) as column_count,
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.notification_preferences')),false)
 and not coalesce(has_table_privilege('anon',to_regclass('public.notification_preferences'),'SELECT,INSERT,UPDATE,DELETE'),true)
 and coalesce(has_table_privilege('authenticated',to_regclass('public.notification_preferences'),'SELECT'),false)
 and coalesce(has_table_privilege('authenticated',to_regclass('public.notification_preferences'),'INSERT'),false)
 and coalesce(has_table_privilege('authenticated',to_regclass('public.notification_preferences'),'UPDATE'),false)
 and not coalesce(has_table_privilege('authenticated',to_regclass('public.notification_preferences'),'DELETE'),true)
 and exists(select 1 from pg_policy where polrelid=to_regclass('public.notification_preferences') and polname='own notification preferences') as secure,
 (select count(*)=3 from information_schema.columns where table_schema='public' and table_name='notification_preferences'
   and column_name in ('review_alerts','product_request_alerts','genre_request_alerts')
   and data_type='boolean' and is_nullable='NO' and column_default='true')
 and coalesce((select prosecdef and proconfig @> array['search_path=""'] and md5(prosrc)=md5($expected$${body}$expected$)
   from pg_proc where oid=to_regprocedure('public.filter_optional_notification()')),false) as filter_ready`;

export function notificationOptionsPending(state) {
  if (state?.prerequisites !== true || state.secure !== true) throw Error('Notification preferences prerequisites or permissions require inspection');
  if (![0, 3].includes(state.column_count)) throw Error('Partial notification options migration; inspect before retrying');
  if (state.column_count === 3 && state.filter_ready !== true) throw Error('Notification options definition requires inspection');
  return state.column_count === 0;
}

export function notificationOptionsMigrationSql() {
  if (!/^begin;\s/i.test(source) || !/commit;\s*$/i.test(source)) throw Error('Expected transactional migration');
  return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,56);
    do $guard$ begin if exists(select 1 from information_schema.columns where table_schema='public' and table_name='notification_preferences'
      and column_name in ('review_alerts','product_request_alerts','genre_request_alerts')) then raise exception 'Notification options schema changed'; end if;end $guard$;
    ${source.replace(/^begin;\s*/i, '').replace(/commit;\s*$/i, '')}
    notify pgrst,'reload schema';commit;`;
}

export async function setupNotificationOptions(env, mode, request = fetch) {
  if (!['inspect', 'apply'].includes(mode) || !env.SUPABASE_ACCESS_TOKEN) throw Error('Notification options setup configuration missing');
  const query = (sql, readOnly) => managementQuery(env.SUPABASE_ACCESS_TOKEN, sql, readOnly, request);
  let state = (await query(notificationOptionsInspectSql, true))?.[0];
  const pending = notificationOptionsPending(state);
  if (mode === 'inspect') return { pending, applied: false };
  if (pending) {
    await query(notificationOptionsMigrationSql(), false);
    state = (await query(notificationOptionsInspectSql, true))?.[0];
  }
  if (notificationOptionsPending(state)) throw Error('Notification options verification failed');
  return { pending: false, applied: pending };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await setupNotificationOptions(process.env, process.argv[2]))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
