/* What Zin Copilot ships to a computer — one catalog, three readers.
 *
 * `scripts/install/installers.py` writes the two zips into `public/download/` and the sizes and
 * checksums next to this file. The page prints them, `/api/download` hands the file over, and
 * `scripts/audit/audit_t109.py` recomputes the sha256 from the bytes on disk, so a page that
 * shows a checksum is showing a checksum that was actually true when it was built.
 */

import data from "./installers.json";

export type Platform = "windows" | "mac";

export type Installer = {
  platform: Platform;
  label: string;
  note: string;
  file: string;
  href: string;
  api: string;
  launcher: string;
  bytes: number;
  sha256: string;
  entries: string[];
};

export const INSTALLERS = data.files as Installer[];
export const INSTALLER_VERSION = data.version as string;
export const APP_URL = data.appUrl as string;

export function installer(platform: string | null): Installer | undefined {
  return INSTALLERS.find((row) => row.platform === platform);
}

/** `1251` → `1.2 KB`. Small numbers read better than a raw byte count. */
export function kilo(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
