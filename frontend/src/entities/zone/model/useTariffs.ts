import { useCallback, useEffect, useState } from 'react';
import { LIST_STATUS, type ListStatus } from '@/shared/config';
import { getTariffOptions, type TariffOption } from '@/shared/staff-api';

type TariffsAnswer = {
  attempt: number;
  items: readonly TariffOption[];
  status: ListStatus;
};

export type TariffsState = {
  items: readonly TariffOption[];
  status: ListStatus;
  reload: () => void;
};

export function useTariffs(isEnabled: boolean): TariffsState {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<TariffsAnswer | null>(null);
  const reload = useCallback(() => setAttempt((current) => current + 1), []);

  useEffect(() => {
    if (!isEnabled) {
      return undefined;
    }

    const controller = new AbortController();

    getTariffOptions({ signal: controller.signal }).then(
      (items) => setAnswer({ attempt, items, status: LIST_STATUS.READY }),
      () => {
        if (!controller.signal.aborted) {
          setAnswer({ attempt, items: [], status: LIST_STATUS.ERROR });
        }
      },
    );

    return () => controller.abort();
  }, [isEnabled, attempt]);

  const isCurrent = isEnabled && answer !== null && answer.attempt === attempt;

  return {
    items: isCurrent ? answer.items : [],
    status: isCurrent ? answer.status : LIST_STATUS.LOADING,
    reload,
  };
}
