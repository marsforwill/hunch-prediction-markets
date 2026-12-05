import { Link } from "react-router-dom";
import { centsLabel, isOpen, money, outcomeLabel, timeLeft } from "../lib/format";
import { useNow } from "../lib/hooks";
import type { MarketView } from "../lib/chain";

export function SplitBar({ price }: { price: number }) {
  const width = Math.round(Math.min(100, Math.max(0, price * 100)));
  return (
    <div className="split" aria-hidden="true">
      <span style={{ width: `${width}%` }} />
    </div>
  );
}

export function MarketCard({ market }: { market: MarketView }) {
  const now = useNow();
  const open = isOpen(market, now);
  return (
    <Link to={`/market/${market.pda}`} className="slip">
      <div className="flex items-center justify-between gap-3">
        <span className="eyebrow">{market.category}</span>
        <span className="text-sm text-muted">
          {market.resolved ? `Settled ${outcomeLabel(market.winningSide)}` : open ? timeLeft(market.endTs, now) : "Awaiting settlement"}
        </span>
      </div>
      <h2 className="serif text-[1.35rem] leading-tight font-medium tracking-[-0.02em]">{market.name}</h2>
      <div>
        <div className="mb-2 flex items-end justify-between">
          <p className="serif text-4xl leading-none">{market.resolved ? outcomeLabel(market.winningSide) : centsLabel(market.price)}</p>
          <p className="text-sm text-muted">{market.resolved ? "outcome" : "YES"}</p>
        </div>
        <SplitBar price={market.resolved ? (market.winningSide === 1 ? 1 : 0) : market.price} />
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>YES {centsLabel(market.price)}</span>
          <span>NO {centsLabel(1 - market.price)}</span>
        </div>
      </div>
      <p className="text-sm text-muted">{money(market.poolUsdc, 0)} mUSDC in the pool</p>
    </Link>
  );
}
