import { useCallback, useEffect, useRef, useState } from 'react';

import type { ToastMessage, ToastTone } from '../types';

const TOAST_DURATION_MS = 2_800;

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const counter = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    },
    [],
  );

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    counter.current += 1;
    setToast({ id: counter.current, message, tone });

    timeoutRef.current = setTimeout(() => {
      setToast(null);
      timeoutRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const dismissToast = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setToast(null);
  }, []);

  return { toast, showToast, dismissToast };
}
