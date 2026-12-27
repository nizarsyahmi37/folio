import { cacheLife } from "next/cache";
import { fetchRepoUncached, type RepoInfo } from "./github-repo.fetch";

export type { RepoInfo };

/** Stars, forks and description, fetched at build time and refreshed hourly. */
export async function fetchRepo(owner: string, repo: string): Promise<RepoInfo | null> {
  "use cache";
  cacheLife("hours");
  return fetchRepoUncached(owner, repo);
}
