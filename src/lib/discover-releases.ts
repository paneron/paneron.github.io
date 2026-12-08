// Build-time release discovery (runs in the Astro static build only).
import { lexer, parser } from 'marked';
import type { ReleaseSummary } from './releases';
import { githubRepoInfo } from './releases';

export function convertFirstBlockToHTML(markdown: string): string {
  return parser([lexer(markdown)[0]]);
}

interface GitHubRelease {
  name: string | null;
  tag_name: string;
  body: string | null;
  published_at: string;
  assets: { name: string; browser_download_url: string }[];
}

export default async function discoverReleases(): Promise<ReleaseSummary[]> {
  console.debug('Discovering releases…');
  let releases: GitHubRelease[];
  try {
    const headers: Record<string, string> = {
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'paneron.org-build',
    };
    if (process.env.GITHUB_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const response = await fetch(
      `https://api.github.com/repos/${githubRepoInfo.owner}/${githubRepoInfo.repo}/releases`,
      { headers },
    );
    if (!response.ok) {
      throw new Error(`GitHub releases request failed: HTTP ${response.status}`);
    }
    releases = (await response.json()) || [];
  } catch (e) {
    console.error('Error fetching product releases');
    throw e;
  }
  if (releases.length < 1) {
    console.warn('Fetched zero product releases');
    return [];
  }
  console.debug('Discovered releases:', releases.length);
  return releases.slice(0, 2).map(processRelease);
}

function processRelease(r: GitHubRelease): ReleaseSummary {
  return {
    name: r.name ?? '',
    tagName: r.tag_name,
    assets: r.assets.map((a) => ({
      name: a.name,
      browser_download_url: a.browser_download_url,
    })),
    bodyHTML: r.body ? convertFirstBlockToHTML(r.body) : '',
    publishedAt: r.published_at,
  };
}
