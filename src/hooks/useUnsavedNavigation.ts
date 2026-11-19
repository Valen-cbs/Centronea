import { useCallback, useRef, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import type { NavigateOptions, To } from 'react-router-dom';
import { useBeforeUnloadWarning } from './useBeforeUnloadWarning.js';

/** Una sola política para botones, historial SPA y cierre de pestaña. */
export function useUnsavedNavigation({ isDirty, isSaving = false, onDiscard = null }: {
  isDirty: boolean;
  isSaving?: boolean;
  onDiscard?: (() => void) | null;
}) {
  const navigate = useNavigate();
  const bypass = useRef(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const allowNextUnload = useBeforeUnloadWarning(isDirty || isSaving);
  const shouldBlock = useCallback(() => !bypass.current && (isDirty || isSaving), [isDirty, isSaving]);
  const blocker = useBlocker(shouldBlock);

  const runWithoutWarning = useCallback(<Result>(action: () => Result) => {
    bypass.current = true;
    try { return action(); }
    finally { bypass.current = false; }
  }, []);

  const requestAction = useCallback((action: () => void) => {
    if (isDirty || isSaving) setPendingAction(() => action);
    else action();
  }, [isDirty, isSaving]);
  const requestNavigation = (path: To, options?: NavigateOptions) => requestAction(() => options ? navigate(path, options) : navigate(path));

  const cancel = () => {
    if (isSaving) return;
    setPendingAction(null);
    if (blocker.state === 'blocked') blocker.reset();
  };
  const proceed = () => {
    setPendingAction(null);
    allowNextUnload();
    if (blocker.state === 'blocked') blocker.proceed();
    else if (pendingAction) runWithoutWarning(pendingAction);
  };
  const discard = () => {
    if (isSaving) return;
    onDiscard?.();
    proceed();
  };
  const navigateAfterSave = (path: To, options?: NavigateOptions) => {
    allowNextUnload();
    return runWithoutWarning(() => options ? navigate(path, options) : navigate(path));
  };

  return {
    isOpen: pendingAction !== null || blocker.state === 'blocked',
    requestNavigation, requestAction, cancel, discard, proceed, navigateAfterSave, allowNextUnload,
  };
}
