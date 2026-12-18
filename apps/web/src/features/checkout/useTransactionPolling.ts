import { useCallback, useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { isFinalStatus } from './checkout.slice';
import { fetchTransaction } from './checkout.thunks';

export interface PollingOptions {
  /** Espera entre consultas. */
  intervalMs?: number;
  /** Consultas antes de rendirse (2 s × 30 = 1 minuto por defecto). */
  maxAttempts?: number;
}

/**
 * Consulta la transacción del checkout hasta que llegue a un estado final.
 * La primera consulta sale de inmediato (también al recargar la página). Si se agotan
 * los intentos, `timedOut` queda en true y `retry` arranca otra ronda.
 * Un error de red no detiene el polling: cuenta como un intento más.
 */
export function useTransactionPolling({
  intervalMs = 2000,
  maxAttempts = 30,
}: PollingOptions = {}) {
  const dispatch = useAppDispatch();
  const transactionId = useAppSelector((state) => state.checkout.transactionId);
  const done = useAppSelector((state) => isFinalStatus(state.checkout.transactionStatus));
  const [round, setRound] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!transactionId || done) return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      attempts += 1;
      const result = await dispatch(fetchTransaction());
      if (cancelled) return;
      if (fetchTransaction.fulfilled.match(result) && isFinalStatus(result.payload.status)) return;
      if (attempts >= maxAttempts) {
        setTimedOut(true);
        return;
      }
      timer = setTimeout(() => void poll(), intervalMs);
    };
    void poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, transactionId, done, intervalMs, maxAttempts, round]);

  const retry = useCallback(() => {
    setTimedOut(false);
    setRound((value) => value + 1);
  }, []);

  return { timedOut, retry };
}
