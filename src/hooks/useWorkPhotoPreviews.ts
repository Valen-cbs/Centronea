import { useLayoutEffect, useRef, useState } from 'react';
import type { AdminWorkEntry } from '../services/adminCommands.js';

export function useWorkPhotoPreviews(entries: readonly AdminWorkEntry[], retained?: File) {
  const current = useRef(new Map<File, string>());
  const [previews, setPreviews] = useState<ReadonlyMap<File, string>>(current.current);
  useLayoutEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return;
    const files = new Set<File>();
    if (retained) files.add(retained);
    for (const { command, status } of entries) {
      if (status !== 'pending') continue;
      if (command.kind === 'crop' && command.photo.file) files.add(command.photo.file);
      if (command.kind === 'save') {
        command.draft.newFiles.forEach(({ file }) => files.add(file));
        command.draft.existingPhotos.forEach(photo => { if (photo.pendingFile) files.add(photo.pendingFile); });
      }
    }
    let changed = false;
    for (const [file, url] of current.current) {
      if (files.has(file)) continue;
      URL.revokeObjectURL(url);
      current.current.delete(file);
      changed = true;
    }
    for (const file of files) {
      if (current.current.has(file) || !(file instanceof Blob)) continue;
      current.current.set(file, URL.createObjectURL(file));
      changed = true;
    }
    if (changed) setPreviews(new Map(current.current));
  }, [entries, retained]);
  useLayoutEffect(() => {
    const urls = current.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  return previews;
}
