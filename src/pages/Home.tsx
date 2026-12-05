import { Link } from "react-router-dom";
import { MarketCard } from "../components/MarketCard";
import { PROGRAM_ID } from "../config";
import { centsLabel, isOpen, shortKey, timeLeft } from "../lib/format";
import { useNow, useTitle } from "../lib/hooks";
import { useMarkets } from "../lib/markets";
import { useSession } from "../lib/session";

export function Home() {
  useTitle("Hunch");
  const { markets, loading, error } = useMarkets();
  const session = useSession();
  const now = useNow();
  const open = markets.filter((market) => isOpen(market, now));
  const shown = (open.length > 0 ? open : markets).slice(0, 6);
  const soonest = [...open].sort((a, b) => a.endTs - b.endTs)[0];

  return (
    <div>
      <section className="grid items-end gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <div>
          <p className="eyebrow">Yes or no, before the week is over</p>
          <h1 className="serif mt-3 max-w-[14ch] text-5xl leading-[0.95] font-medium tracking-[-0.03em] sm:text-7xl">
            Take a side before the clock runs out.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Hunch is a short-horizon desk on Solana. Pick YES or NO, pay with devnet USDC, and the price is the pm-AMM pool — not an order book you have to wait on.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/markets" className="btn btn-ink">
              Browse the desk
            </Link>
            <button type="button" className="btn btn-line" onClick={() => session.setConnectOpen(true)}>
              {session.publicKey ? "Wallet connected" : "Connect a wallet"}
            </button>
          </div>
        </div>
        {soonest ? (
          <Link to={`/market/${soonest.pda}`} className="slip border-l-4 border-l-lime">
            <p className="eyebrow">Ending soon</p>
            <p className="serif text-2xl leading-tight">{soonest.name}</p>
            <p className="serif text-6xl leading-none">{centsLabel(soonest.price)}</p>
            <p className="text-sm text-muted">YES · {timeLeft(soonest.endTs, now)} left</p>
          </Link>
        ) : null}
      </section>

      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 className="serif text-3xl">On the desk</h2>
          <Link to="/markets" className="text-sm text-muted">
            All markets
          </Link>
        </div>
        {loading ? <p className="text-muted">Reading the pm-AMM…</p> : null}
        {error ? <p className="text-no">{error}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((market) => (
            <MarketCard key={market.pda} market={market} />
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-4 md:grid-cols-3">
        {[
          ["Connect", "Phantom, Solflare, or a devnet wallet that asks the faucet for play-money mUSDC."],
          ["Buy a side", "One Solana transaction. You hold YES or NO tokens. The pool's price moves."],
          ["Claim", "After the clock, the creator settles. The winning token redeems 1 for 1 mUSDC."],
        ].map(([title, copy]) => (
          <article key={title} className="panel">
            <h3 className="serif text-2xl">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{copy}</p>
          </article>
        ))}
      </section>

      <section className="panel mt-4">
        <p className="eyebrow">Why this pool</p>
        <h2 className="serif mt-2 text-3xl">A price that is built for a question with a deadline.</h2>
        <p className="mt-3 max-w-3xl text-muted">
          An order book is empty until someone sits there. A constant-product pool is shaped for tokens that do not expire, so liquidity providers get run over as the clock runs out. The pm-AMM concentrates liquidity around 50% and pulls it in as expiry approaches, which is the shape of a yes/no that resolves soon. Hunch is the desk on top of that program ({shortKey(PROGRAM_ID.toBase58())}). Swaps pay a 2% fee on the USDC leg, split between the protocol and the market creator.
        </p>
      </section>
    </div>
  );
}
