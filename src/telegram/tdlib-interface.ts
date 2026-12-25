import type { Invoke, Update as TdUpdate } from 'tdlib-types';

export interface TdClientLike {
  invoke: Invoke;
  on(event: 'update', listener: (update: TdUpdate) => void): unknown;
  on(event: 'error', listener: (err: unknown) => void): unknown;
  off(event: 'update', listener: (update: TdUpdate) => void): unknown;
  off(event: 'error', listener: (err: unknown) => void): unknown;
  close(): Promise<void>;
  isClosed(): boolean;
}

export type TdClientFactory = () => TdClientLike;

export interface TdErrorShape {
  code: number | undefined;
  message: string;
}

export function extractTdError(err: unknown): TdErrorShape {
  if (typeof err === 'object' && err !== null) {
    const record = err as { code?: unknown; message?: unknown };
    const code = typeof record.code === 'number' ? record.code : undefined;
    const message = typeof record.message === 'string' ? record.message : String(err);
    return { code, message };
  }
  return { code: undefined, message: String(err) };
}
