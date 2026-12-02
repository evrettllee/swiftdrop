import { useRef, useState } from 'react';
import {
  refreshCourierProfile,
  setCourierProfile,
  setCourierShiftTransitionPending,
} from '@/entities/courier';
import {
  type CapturedPoint,
  type GeoProblem,
  getCurrentCapturedPoint,
} from '@/features/courier-location';
import { API_ERROR_MESSAGES, ApiError, getApiErrorMessage, HTTP_STATUS } from '@/shared/api';
import { setAvailability } from '../api/set-availability';

export const LINE_SWITCH = {
  ON: 'on',
  OFF: 'off',
} as const;

export type LineSwitch = (typeof LINE_SWITCH)[keyof typeof LINE_SWITCH];

type LineSwitchOptions = {
  // Sends the first position on the line at once.
  sendPoint: (captured: CapturedPoint) => Promise<void>;
  // The line changed: the results of the day are loaded again.
  onSwitched: (isAvailable: boolean) => void;
};

// Going on and off the line. Going on asks the browser for the position first: without it the
// courier stays off the line and sees why.
export function useLineSwitch({ sendPoint, onSwitched }: LineSwitchOptions) {
  const [pending, setPending] = useState<LineSwitch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [geoProblem, setGeoProblem] = useState<GeoProblem | null>(null);
  // Set at once, so a second press is ignored before any render could mark the buttons busy.
  const isBusy = useRef(false);

  async function run(kind: LineSwitch, task: () => Promise<void>): Promise<void> {
    if (isBusy.current) {
      return;
    }

    isBusy.current = true;
    setCourierShiftTransitionPending(true);
    setPending(kind);
    setError(null);

    try {
      await task();
    } catch (failure) {
      setError(getApiErrorMessage(failure, API_ERROR_MESSAGES.GENERIC));
    } finally {
      isBusy.current = false;
      setCourierShiftTransitionPending(false);
      setPending(null);
    }
  }

  const goOnline = () =>
    run(LINE_SWITCH.ON, async () => {
      setGeoProblem(null);
      const captured = await getCurrentCapturedPoint();

      if (typeof captured === 'string') {
        setGeoProblem(captured);
        return;
      }

      setCourierProfile(await setAvailability(true));
      onSwitched(true);
      // The acknowledgement is not awaited: the buttons are free as soon as the line changed.
      void sendPoint(captured);
    });

  // A conflict means the courier has an order the page did not know of yet (accepted in another
  // tab): the profile is loaded again and its order replaces the line. The text of the backend
  // stays for a conflict of another kind (the profile was busy).
  const goOffline = () =>
    run(LINE_SWITCH.OFF, async () => {
      try {
        setCourierProfile(await setAvailability(false));
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === HTTP_STATUS.CONFLICT) {
          await refreshCourierProfile();
        }

        throw failure;
      }

      onSwitched(false);
    });

  return { pending, error, geoProblem, goOnline, goOffline };
}
