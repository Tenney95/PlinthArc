import { invoke, isTauri } from '@tauri-apps/api/core';

export function isDesktop(): boolean {
  return isTauri();
}

export function chooseDirectory(start: string): Promise<string | null> {
  return invoke<string | null>('choose_directory', { start });
}
