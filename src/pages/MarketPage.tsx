import { Link, useParams } from "react-router-dom";
import { PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { SplitBar } from "../components/MarketCard";
import { TradeTicket } from "../components/TradeTicket";
import { accountUrl, readOutcomeBalances, tradeError, txUrl, type MarketView } from "../lib/chain";
import { centsLabel, formatWhen, isOpen, money, outcomeLabel, shortKey, timeLeft, tokens } from "../lib/format";
import { useNow, useTitle } from "../lib/hooks";
import { useMarkets } from "../lib/markets";
import { useSession } from "../lib/session";

export function MarketPage() {
  const { pda = "" } = useParams();
  const { markets, loading, refresh } = useMarkets();
  const now = useNow(1000);
  const market = markets.find((entry) => entry.pda === pda);
  useTitle(market?.name ?? "Market");

  if (loading && !market) return <p className="text-muted">Reading this market…</p>;
  if (!market) {
    return (
      <div>
        <h1 className="serif text-4xl">That market is not on the desk.</h1>
        <Link to="/markets" className="btn btn-ink mt-4">
          Back to markets
        </Link>
      </div>
    );
  }

  const open = isOpen(market, now);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <article>
        <p className="eyebrow">
          {market.category} · {market.resolved ? `Settled ${outcomeLabel(market.winningSide)}` : open ? `${timeLeft(market.endTs, now)} left` : "Clock has run out"}
        </p>
        <h1 className="serif mt-2 text-4xl leading-tight sm:text-5xl">{market.name}</h1>
        <p className="mt-3 max-w-xl text-muted">{market.blurb}</p>
        <div className="mt-8">
          <p className="serif text-7xl leading-none">{market.resolved ? outcomeLabel(market.winningSide) : centsLabel(market.price)}</p>
          <p className="mt-2 text-sm text-muted">
            {market.resolved ? "Winning side." : "Price of YES. 56¢ means the pool is pricing a 56% chance."}
          </p>
          <div className="mt-4 max-w-md">
            <SplitBar price={market.resolved ? (market.winningSide === 1 ? 1 : 0) : market.price} />
          </div>
        </div>
        <dl className="mt-8 grid max-w-xl grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Pool</dt>
            <dd className="text-lg">{money(market.poolUsdc, 0)} mUSDC</dd>
          </div>
          <div>
            <dt className="text-muted">Clock</dt>
            <dd className="text-lg">{formatWhen(market.endTs)}</dd>
          </div>
          <div>
            <dt className="text-muted">Fee</dt>
            <dd className="text-lg">2% on USDC</dd>
          </div>
        </dl>
        <p className="mt-6 max-w-xl text-sm text-muted">
          Settlement is the market creator ({" "}
          <a className="underline" href={accountUrl(market.authority)} target="_blank" rel="noreferrer">
            {shortKey(market.authority)}
          </a>
          ), after the clock. pm-AMM does not have an oracle yet. YES and NO together can always be redeemed 1 for 1 for mUSDC.
        </p>
      </article>
      <div className="lg:sticky lg:top-24">
        {open ? (
          <TradeTicket market={market} onDone={refresh} />
        ) : (
          <SettlePanel market={market} onDone={refresh} />
        )}
      </div>
    </div>
  );
}

function SettlePanel({ market, onDone }: { market: MarketView; onDone: () => Promise<void> }) {
  const session = useSession();
  const [holdings, setHoldings] = useState({ yes: 0, no: 0 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const isCreator = session.publicKey?.toBase58() === market.authority;

  useEffect(() => {
    if (!session.publicKey) return;
    let cancel = false;
    readOutcomeBalances(session.publicKey, market).then((next) => {
      if (!cancel) setHoldings(next);
    });
    return () => {
      cancel = true;
    };
  }, [session.publicKey, market]);

  async function resolve(side: "yes" | "no") {
    if (!session.client) return;
    setBusy(true);
    setMessage(null);
    try {
      const sig = await session.client.send.resolveMarket(new PublicKey(market.pda), side);
      setSignature(sig);
      setMessage(`Settled ${side.toUpperCase()}.`);
      await onDone();
    } catch (error) {
      setMessage(tradeError(error));
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!session.client) return;
    setBusy(true);
    setMessage(null);
    try {
      const sig = await session.client.send.claimWinnings(new PublicKey(market.pda));
      setSignature(sig);
      setMessage("Winnings claimed.");
      await session.refreshBalances();
      await onDone();
    } catch (error) {
      setMessage(tradeError(error));
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    if (!session.client) return;
    const micro = Math.floor(Math.min(holdings.yes, holdings.no) * 1_000_000);
    if (micro <= 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const sig = await session.client.send.redeemPair(new PublicKey(market.pda), micro);
      setSignature(sig);
      setMessage("Redeemed equal YES and NO for mUSDC.");
      await session.refreshBalances();
      await onDone();
    } catch (error) {
      setMessage(tradeError(error));
    } finally {
      setBusy(false);
    }
  }

  const winning = market.winningSide === 1 ? holdings.yes : market.winningSide === 2 ? holdings.no : 0;

  return (
    <div className="ticket">
      <p className="eyebrow text-[#b7ad9f]">{market.resolved ? "Settled" : "Waiting on the creator"}</p>
      <p className="serif mt-2 text-4xl">{market.resolved ? outcomeLabel(market.winningSide) : "Clock's done"}</p>
      <p className="mt-2 text-sm text-[#d9d0c3]">
        You hold {tokens(holdings.yes)} YES and {tokens(holdings.no)} NO.
      </p>
      {!market.resolved && isCreator ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-lime" disabled={busy} onClick={() => void resolve("yes")}>
            Settle YES
          </button>
          <button type="button" className="btn bg-[#c4452d] text-white" disabled={busy} onClick={() => void resolve("no")}>
            Settle NO
          </button>
        </div>
      ) : null}
      {!market.resolved && !isCreator ? (
        <p className="mt-3 text-sm text-[#d9d0c3]">Only the creator can settle this market. Create your own if you want to resolve one.</p>
      ) : null}
      {market.resolved && winning > 0 ? (
        <button type="button" className="btn btn-lime mt-4 w-full" disabled={busy || !session.client} onClick={() => (session.client ? void claim() : session.setConnectOpen(true))}>
          Claim {tokens(winning)} mUSDC
        </button>
      ) : null}
      {Math.min(holdings.yes, holdings.no) > 0.000001 ? (
        <button type="button" className="btn btn-line mt-2 w-full !text-[#f6f1e7]" disabled={busy} onClick={() => void redeem()}>
          Redeem equal YES + NO
        </button>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm" role="status">
          {message}{" "}
          {signature ? (
            <a className="underline" href={txUrl(signature)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
