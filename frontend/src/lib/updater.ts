import { compareSemver } from "./format";

export const APP_VERSION = "1.0.0";
export const GITHUB_REPO = "bishalsarkar246800-spec/QuantLens";

export interface UpdateStatus {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseNotes: string;
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    return {
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      hasUpdate: false,
      releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
      releaseNotes: "Up to date (no published release found yet).",
    };
  }
  const data = await res.json();
  const latest = String(data.tag_name ?? APP_VERSION).replace(/^v/i, "");
  return {
    currentVersion: APP_VERSION,
    latestVersion: latest,
    hasUpdate: compareSemver(latest, APP_VERSION) > 0,
    releaseUrl: String(data.html_url ?? `https://github.com/${GITHUB_REPO}/releases`),
    releaseNotes: String(data.body ?? "").slice(0, 400),
  };
}
