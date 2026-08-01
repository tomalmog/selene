import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadData, demoToday, type SeleneData } from './data';
import type { DayRecord } from './synthetic';

interface SeleneContextValue {
  data: SeleneData | null;
  today: DayRecord | null;
}

const SeleneContext = createContext<SeleneContextValue>({ data: null, today: null });

export function SeleneProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SeleneData | null>(null);

  useEffect(() => {
    loadData().then(setData);
  }, []);

  const today = data ? demoToday(data.records) : null;

  return <SeleneContext.Provider value={{ data, today }}>{children}</SeleneContext.Provider>;
}

// Pages render nothing until data is ready (loads instantly in demo mode).
export function useSelene(): { data: SeleneData; today: DayRecord } | null {
  const { data, today } = useContext(SeleneContext);
  if (!data || !today) return null;
  return { data, today };
}
