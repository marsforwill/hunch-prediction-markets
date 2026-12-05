import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DESK } from "../config";
import { discoverMarkets, fetchViews, sortDesk, tradeError, type MarketView } from "./chain";

type MarketsValue = {
  markets: MarketView[];
  loading: boolean;
  error: string | null;
  warning: string | null;
  refresh: () => Promise<void>;
  remember: (pda: string) => void;
  loadMore: () => Promise<void>;
  discovering: boolean;
};

const MarketsContext = createContext<MarketsValue | null>(null);

export function MarketsProvider({ children }: { children: ReactNode }) {
  const extras = useRef<string[]>([]);
  const [markets, setMarkets] = useState<MarketView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const pdas = [...DESK.markets.map((market) => market.pda), ...extras.current];
      const views = sortDesk(await fetchViews(pdas));
      setMarkets(views);
      setError(views.length === 0 ? "No desk markets came back from devnet." : null);
      setWarning(null);
    } catch (err) {
      setError(tradeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const remember = useCallback((pda: string) => {
    if (!extras.current.includes(pda)) extras.current.push(pda);
  }, []);

  const loadMore = useCallback(async () => {
    setDiscovering(true);
    setWarning(null);
    try {
      const found = await discoverMarkets(36);
      setMarkets((current) => {
        const seen = new Set(current.map((market) => market.pda));
        const extra = found.filter((market) => !seen.has(market.pda));
        return sortDesk([...current, ...extra]);
      });
    } catch (err) {
      setWarning(tradeError(err));
    } finally {
      setDiscovering(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 20_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const value = useMemo(
    () => ({ markets, loading, error, warning, refresh, remember, loadMore, discovering }),
    [markets, loading, error, warning, refresh, remember, loadMore, discovering],
  );

  return <MarketsContext.Provider value={value}>{children}</MarketsContext.Provider>;
}

export function useMarkets(): MarketsValue {
  const value = useContext(MarketsContext);
  if (!value) throw new Error("useMarkets must be used inside MarketsProvider");
  return value;
}
