import {useEffect, useState} from 'react';
import {getManilaClockParts, type ManilaClockParts} from '../utils/manilaTime';

export function useManilaClock(): ManilaClockParts {
  const [clock, setClock] = useState<ManilaClockParts>(() => getManilaClockParts());

  useEffect(() => {
    const tick = () => setClock(getManilaClockParts());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return clock;
}
