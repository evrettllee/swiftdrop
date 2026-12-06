import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ListPageSize } from '@/shared/config';
import {
  type CouriersMapQuery,
  getManagerCouriers,
  type ManagerCouriersPage,
  type ManagerCourierSort,
} from '@/shared/staff-api';

export type CouriersListFilterInput = CouriersMapQuery & {
  sort: ManagerCourierSort;
  limit: ListPageSize;
  page: number;
};

export type ListAnswer = {
  requestKey: string;
  attempt: number;
  data: ManagerCouriersPage | null;
  receivedAt: number;
  isFailed: boolean;
};

function requestKeyOf(input: CouriersListFilterInput): { scopeKey: string; requestKey: string } {
  const scopeKey = JSON.stringify([
    input.states,
    input.vehicleTypes,
    input.search,
    input.sort,
    input.limit,
  ]);

  return { scopeKey, requestKey: `${scopeKey}:${input.page}` };
}

export function useCouriersList(input: CouriersListFilterInput) {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<ListAnswer | null>(null);
  const snapshotRef = useRef({ scope: '', attempt: -1, until: null as number | null });
  const reload = useCallback(() => setAttempt((current) => current + 1), []);
  const { scopeKey, requestKey } = useMemo(() => requestKeyOf(input), [input]);

  useEffect(() => {
    const controller = new AbortController();
    const snap = snapshotRef.current;
    const until = snap.scope === scopeKey && snap.attempt === attempt ? snap.until : null;

    getManagerCouriers({ ...input, until }, controller.signal).then(
      (data) => {
        snapshotRef.current = { scope: scopeKey, attempt, until: data.until };
        setAnswer({ requestKey, attempt, data, receivedAt: Date.now(), isFailed: false });
      },
      () => {
        if (!controller.signal.aborted) {
          setAnswer((prev) => ({
            requestKey,
            attempt,
            data: prev?.data ?? null,
            receivedAt: prev?.receivedAt ?? Date.now(),
            isFailed: true,
          }));
        }
      },
    );

    return () => controller.abort();
  }, [scopeKey, requestKey, attempt, input]);

  return {
    answer,
    isLoading: answer === null || answer.requestKey !== requestKey || answer.attempt !== attempt,
    reload,
  };
}
