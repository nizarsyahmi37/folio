export type RepoInfo = { stars: number; forks: number; description: string | null };

/** Fetches a repository from the GitHub API; `null` when offline or rate limited. */
export async function fetchRepoUncached(owner: string, repo: string): Promise<RepoInfo | null> {
  try {
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      stargazers_count: number;
      forks_count: number;
      description: string | null;
    };
    return { stars: data.stargazers_count, forks: data.forks_count, description: data.description };
  } catch {
    // Offline or rate limited: the card still links to the repository.
    return null;
  }
}
