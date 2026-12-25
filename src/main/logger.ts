import log from 'electron-log/main';
import { redactSensitiveText } from '../shared/domain';

let initialized = false;

function sanitizeArg(arg: unknown): string {
  if (arg instanceof Error) {
    return redactSensitiveText(`${arg.name}: ${arg.message}`);
  }
  if (typeof arg === 'string') {
    return redactSensitiveText(arg);
  }
  try {
    return redactSensitiveText(JSON.stringify(arg));
  } catch {
    return '[UNSERIALIZABLE]';
  }
}

export function initLogger(): void {
  if (initialized) {
    return;
  }
  log.transports.file.maxSize = 5 * 1024 * 1024;
  log.transports.file.level = 'info';
  log.transports.console.level = process.env.NODE_ENV === 'development' ? 'info' : 'warn';
  log.hooks.push((message) => {
    message.data = message.data.map(sanitizeArg);
    return message;
  });
  initialized = true;
}

export const logger = {
  info(msg: string, ...args: unknown[]): void {
    initLogger();
    log.info(redactSensitiveText(msg), ...args.map(sanitizeArg));
  },
  warn(msg: string, ...args: unknown[]): void {
    initLogger();
    log.warn(redactSensitiveText(msg), ...args.map(sanitizeArg));
  },
  error(msg: string, ...args: unknown[]): void {
    initLogger();
    log.error(redactSensitiveText(msg), ...args.map(sanitizeArg));
  },
};
