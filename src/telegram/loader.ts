import fs from 'node:fs';
import path from 'node:path';
import { getTdjson, getTdlibInfo } from 'prebuilt-tdlib';
import * as tdl from 'tdl';
import type { TdClientFactory, TdClientLike } from './tdlib-interface';

export interface LoadedTdlibInfo {
  tdjsonPath: string;
  version: string;
  commit: string;
}

let configuredInfo: LoadedTdlibInfo | null = null;

/**
 * Resolves the native TDLib shared library path, handling Electron asar packaging
 * where native binaries (.dll, .so, .dylib) live under app.asar.unpacked.
 */
export function resolveTdjsonPath(rawPath: string, isPackaged: boolean): string {
  const normalized = path.normalize(rawPath);
  if (!isPackaged) {
    return normalized;
  }
  const asarSegment = `${path.sep}app.asar${path.sep}`;
  if (normalized.includes(asarSegment)) {
    return normalized.replace(asarSegment, `${path.sep}app.asar.unpacked${path.sep}`);
  }
  return normalized;
}

export function configureTdlib(isPackaged: boolean, verbosityLevel = 1): LoadedTdlibInfo {
  if (configuredInfo) {
    return configuredInfo;
  }

  const rawPath = getTdjson();
  const tdjsonPath = resolveTdjsonPath(rawPath, isPackaged);
  if (!fs.existsSync(tdjsonPath)) {
    throw new Error(
      `TDLib native library was not found at "${tdjsonPath}". Ensure prebuilt-tdlib binaries are unpacked properly.`,
    );
  }

  const info = getTdlibInfo();
  tdl.configure({ tdjson: tdjsonPath, verbosityLevel });
  configuredInfo = {
    tdjsonPath,
    version: info.version,
    commit: info.commit,
  };
  return configuredInfo;
}

export const createRealTdClient: TdClientFactory = (): TdClientLike => {
  const client = tdl.createBareClient();
  return client as unknown as TdClientLike;
};

export function getLoadedTdlibVersion(): string {
  if (configuredInfo) {
    return configuredInfo.version;
  }
  return getTdlibInfo().version;
}
