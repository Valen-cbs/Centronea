import type { PhotoHistory } from '../types/catalog.js';
import type { AdminPhotoCommand, AdminReceipt } from './adminCommands.js';

export function projectAdminPhotoChange(command: AdminPhotoCommand, receipt: AdminReceipt | undefined,
  currentUrl: string, history: PhotoHistory, date: string, previews: ReadonlyMap<File, string>) {
  const file = command.kind === 'crop' ? command.photo.file : undefined;
  const url = receipt?.fotos?.[command.photo.index] ??
    (command.kind === 'restore-photo' ? command.photo.url : file && previews.get(file));
  if (!url || url === currentUrl) return null;
  const revisions = receipt?.photoHistory ?? (command.kind === 'restore-photo' ? history[url] ?? []
    : [...(history[currentUrl] ?? []), { url: currentUrl, savedAt: date }]);
  return { url, revisions };
}
