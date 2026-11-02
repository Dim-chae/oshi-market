import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { processWithdrawal, type Withdrawal } from './process';

export async function approveWithdrawal(db: SupabaseClient, id: string, actor: string, projectUrl: string) {
  const photos = db.storage.from('listing-photos');
  return processWithdrawal({
    async operation(action) {
      const result = await db.rpc('withdrawal_operation', { p_id: id, p_actor: actor, p_action: action });
      if (result.error || !result.data) throw Error('withdrawal unavailable');
      return result.data as Withdrawal;
    },
    async files(userId) {
      const result = await photos.list(userId, { limit: 10, sortBy: { column: 'name', order: 'asc' } });
      if (result.error || !result.data || result.data.some(file => !file.id)) throw Error('file listing failed');
      return result.data.map(file => `${userId}/${file.name}`);
    },
    async archive(path, destination) {
      // A previous attempt may have copied the object before its response was lost.
      const existing = await db.storage.from('withdrawal-retained').exists(destination);
      if (existing.error) throw Error('archive check failed');
      if (existing.data) return;
      const copy = await photos.copy(path, destination, { destinationBucket: 'withdrawal-retained' });
      if (copy.error) {
        const check = await db.storage.from('withdrawal-retained').exists(destination);
        if (check.error || !check.data) throw Error('archive failed');
      }
    },
    async remove(paths) {
      const result = await photos.remove(paths);
      if (result.error) throw Error('file cleanup failed');
    },
    async deleteIdentity(userId) {
      const current = await db.auth.admin.getUserById(userId);
      if (current.error?.status === 404) return; // Completion still verifies the retained Auth row in the database.
      if (current.error || !current.data.user) throw Error('identity lookup failed');
      if ((current.data.user as { deleted_at?: string }).deleted_at) return;
      const result = await db.auth.admin.deleteUser(userId, true);
      if (result.error) throw Error('identity cleanup failed');
    },
  }, projectUrl);
}
