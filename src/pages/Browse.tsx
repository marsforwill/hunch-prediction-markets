import { useMemo, useState } from "react";
import { MarketCard } from "../components/MarketCard";
import { isOpen } from "../lib/format";
import { useNow, useTitle } from "../lib/hooks";
import { useMarkets } from "../lib/markets";

type Filter = "open" | "soon" | "settled" | "all";

export function Browse() {
  useTitle("Markets");
  const { markets, loading, error, warning, loadMore, discovering } = useMarkets();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets.filter((market) => {
      if (q && !market.name.toLowerCase().includes(q) && !market.category.toLowerCase().includes(q)) return false;
      if (filter === "open") return isOpen(market, now);
      if (filter === "soon") return isOpen(market, now) && market.endTs * 1000 - now < 48 * 3600 * 1000;
      if (filter === "settled") return market.resolved || market.endTs * 1000 <= now;
      return true;
    });
  }, [markets, filter, query, now]);

  return (
    <div>
      <p className="eyebrow">Devnet desk</p>
      <h1 className="serif mt-2 text-5xl">Markets</h1>
      <p className="mt-3 max-w-2xl text-muted">
        The desk is a curated set of live pm-AMM markets with real liquidity. Load more if you want the wider devnet book.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(
          [
            ["open", "Open"],
            ["soon", "Ending in 48h"],
            ["settled", "Settled"],
            ["all", "Everything loaded"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={`btn !py-2 text-sm ${filter === id ? "btn-ink" : "btn-line"}`} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
        <input className="field max-w-xs" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className="btn btn-line !py-2 text-sm" onClick={() => void loadMore()} disabled={discovering}>
          {discovering ? "Loading the book…" : "Load more from devnet"}
        </button>
      </div>
      {loading ? <p className="mt-6 text-muted">Reading markets…</p> : null}
      {error ? <p className="mt-6 text-no">{error}</p> : null}
      {warning ? <p className="mt-4 text-sm text-muted">{warning}</p> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((market) => (
          <MarketCard key={market.pda} market={market} />
        ))}
      </div>
      {!loading && shown.length === 0 ? <p className="mt-6 text-muted">Nothing in this filter.</p> : null}
    </div>
  );
}
