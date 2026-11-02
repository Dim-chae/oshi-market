export type Withdrawal = {
  id: string; userId: string; state: 'pending' | 'processing' | 'completed';
  filesDone: boolean; retainPhotos: string[];
};
export type WithdrawalDependencies = {
  operation(action: 'begin' | 'files_done' | 'finish'): Promise<Withdrawal>;
  files(userId: string): Promise<string[]>;
  archive(path: string, destination: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  deleteIdentity(userId: string): Promise<void>;
};

export function ownedPhotoPath(url: string, projectUrl: string, userId: string) {
  const base = `${projectUrl}/storage/v1/object/public/listing-photos/`;
  if (!url.startsWith(base)) return null;
  const path = url.slice(base.length);
  return new RegExp(`^${userId}/[a-zA-Z0-9_-]+\\.[a-zA-Z0-9]+$`).test(path) ? path : null;
}

export async function processWithdrawal(deps: WithdrawalDependencies, projectUrl: string) {
  let state = await deps.operation('begin');
  if (state.state === 'completed') return state;
  if (state.state !== 'processing') throw Error('withdrawal unavailable');
  if (!state.filesDone) {
    const files = await deps.files(state.userId);
    const retained = new Set(state.retainPhotos.map(url => ownedPhotoPath(url, projectUrl, state.userId)).filter(Boolean));
    for (const path of files) {
      if (!ownedPhotoPath(`${projectUrl}/storage/v1/object/public/listing-photos/${path}`, projectUrl, state.userId)) throw Error('invalid file');
      if (retained.has(path)) await deps.archive(path, `${state.id}/${path.split('/')[1]}`);
    }
    if (files.length) await deps.remove(files);
    if ((await deps.files(state.userId)).length) return state;
    for (const path of retained) {
      if (path) await deps.archive(path, `${state.id}/${path.split('/')[1]}`);
    }
    state = await deps.operation('files_done');
  }
  await deps.deleteIdentity(state.userId);
  return deps.operation('finish');
}
