import { GitFork, Star } from "lucide-react";
import { cacheLife } from "next/cache";
import { GitHubIcon } from "@/components/site-links";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

type RepoInfo = { stars: number; forks: number; description: string | null };

async function fetchRepo(owner: string, repo: string): Promise<RepoInfo | null> {
  "use cache";
  cacheLife("hours");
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

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/**
 * A link to a GitHub repository with its star and fork counts, fetched at
 * build time and refreshed hourly. Set `GITHUB_TOKEN` to avoid GitHub's
 * rate limit for anonymous requests.
 */
export async function GithubInfo({ owner, repo }: { owner: string; repo: string }) {
  const info = await fetchRepo(owner, repo);
  return (
    <a
      href={`https://github.com/${owner}/${repo}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        focusRing,
        "not-prose my-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-foreground hover:bg-muted"
      )}
    >
      <span className="flex items-center gap-2 font-medium">
        <GitHubIcon className="size-4" />
        {owner}/{repo}
        <span className="sr-only"> on GitHub (opens in new tab)</span>
      </span>
      {info ? (
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <Star aria-hidden className="size-4" />
            {compact.format(info.stars)}
            <span className="sr-only"> stars</span>
          </span>
          <span className="flex items-center gap-1">
            <GitFork aria-hidden className="size-4" />
            {compact.format(info.forks)}
            <span className="sr-only"> forks</span>
          </span>
        </span>
      ) : null}
    </a>
  );
}
