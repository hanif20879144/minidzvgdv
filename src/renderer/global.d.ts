import type { TelegramManagerApi } from '../shared/ipc';

declare global {
  interface Window {
    telegramManager?: TelegramManagerApi;
  }
}

export {};
