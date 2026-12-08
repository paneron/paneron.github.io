export type UserOS = 'macOS' | 'Windows' | 'Ubuntu Linux';

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

/** Release data passed from the static build to the client island. */
export interface ReleaseSummary {
  name: string;
  tagName: string;
  assets: ReleaseAsset[];
  bodyHTML: string;
  publishedAt: string;
}

export const githubRepoInfo = {
  owner: 'paneron',
  repo: 'paneron',
};

export const allReleasesURL =
  `https://github.com/${githubRepoInfo.owner}/${githubRepoInfo.repo}/releases`;

export function getSpecificDLLink(
  assets: ReleaseAsset[],
  releaseName: string,
  userOS: UserOS,
): string | undefined {
  let expectedOSAssetName: string;

  if (userOS === 'Windows') {
    expectedOSAssetName = `paneron-desktop-${releaseName}-portable.exe`;
  } else if (userOS === 'macOS') {
    expectedOSAssetName = `paneron-desktop-${releaseName}.dmg`;
  } else {
    expectedOSAssetName = `paneron-desktop-${releaseName}.snap`;
  }

  const asset = assets.find((a) => a.name === expectedOSAssetName);
  return asset && asset.browser_download_url ? asset.browser_download_url : undefined;
}
