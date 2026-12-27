import { fetchRepoUncached, type RepoInfo } from "./github-repo.fetch";

export type { RepoInfo };

/** `fetchRepo` for `npm run build:static`: fetched once at build time. */
export async function fetchRepo(owner: string, repo: string): Promise<RepoInfo | null> {
  return fetchRepoUncached(owner, repo);
}
