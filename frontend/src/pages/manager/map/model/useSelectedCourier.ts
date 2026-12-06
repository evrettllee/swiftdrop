import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { currentSearchParams } from '@/shared/lib/list-params';
import { COURIER_PARAM } from '../config/map';

const COURIER_ID_PATTERN = /^[1-9]\d{0,9}$/;

export function useSelectedCourier() {
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const pathnameRef = useRef(pathname);
  const setSearchParamsRef = useRef(setSearchParams);

  useEffect(() => {
    pathnameRef.current = pathname;
    setSearchParamsRef.current = setSearchParams;
  }, [pathname, setSearchParams]);

  const raw = searchParams.get(COURIER_PARAM);
  const selectedId = raw !== null && COURIER_ID_PATTERN.test(raw) ? Number(raw) : null;

  const select = useCallback((courierId: number | null) => {
    setSearchParamsRef.current(
      (current) => {
        const next = currentSearchParams(pathnameRef.current, current);

        if (courierId === null) {
          next.delete(COURIER_PARAM);
        } else {
          next.set(COURIER_PARAM, String(courierId));
        }

        return next;
      },
      { replace: true },
    );
  }, []);

  return { selectedId, select };
}
