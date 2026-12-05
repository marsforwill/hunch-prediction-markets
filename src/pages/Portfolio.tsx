import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { readPositions, type Position } from "../lib/chain";
import { centsLabel, money, outcomeLabel, tokens } from "../lib/format";
import { useTitle } from "../lib/hooks";
import { useMarkets } from "../lib/markets";
import { useSession } from "../lib/session";

export function Portfolio() {
  useTitle("Portfolio");
  const session = useSession();
  const { markets } = useMarkets();
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!session.publicKey) {
      setPositions([]);
      return;
    }
    let cancel = false;
    setLoading(true);
    readPositions(session.publicKey, markets)
      .then((next) => {
        if (!cancel) setPositions(next);
      })
      .catch((error: unknown) => {
        if (!cancel) setNote(error instanceof Error ? error.message : "Could not read positions.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [session.publicKey, markets, session.balances?.usdc]);

  return (
    <div>
      <p className="eyebrow">Your book</p>
      <h1 className="serif mt-2 text-5xl">Portfolio</h1>
      {!session.publicKey ? (
        <div className="panel mt-6">
          <p>Connect Phantom, Solflare, or a devnet wallet to see positions.</p>
          <button type="button" className="btn btn-ink mt-4" onClick={() => session.setConnectOpen(true)}>
            Connect
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="panel">
              <p className="text-sm text-muted">mUSDC</p>
              <p className="serif text-4xl">{money(session.balances?.usdc ?? 0)}</p>
            </div>
            <div className="panel">
              <p className="text-sm text-muted">SOL for fees</p>
              <p className="serif text-4xl">{money(session.balances?.sol ?? 0, 4)}</p>
            </div>
            <div className="panel">
              <p className="text-sm text-muted">Marked value</p>
              <p className="serif text-4xl">{money(positions.reduce((sum, position) => sum + position.value, 0))}</p>
            </div>
          </div>
          <button type="button" className="btn btn-line mt-4" onClick={() => void session.fundActiveWallet().then(setNote)}>
            Get devnet mUSDC
          </button>
          {note ? <p className="mt-3 text-sm">{note}</p> : null}
          {session.notice ? <p className="mt-2 text-sm text-muted">{session.notice}</p> : null}
          {loading ? <p className="mt-6 text-muted">Reading token accounts…</p> : null}
          <div className="mt-6 grid gap-3">
            {positions.map((position) => (
              <Link key={position.market.pda} to={`/market/${position.market.pda}`} className="slip !min-h-0">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="eyebrow">{position.market.resolved ? `Settled ${outcomeLabel(position.market.winningSide)}` : centsLabel(position.market.price)}</p>
                    <h2 className="serif text-2xl">{position.market.name}</h2>
                  </div>
                  <p className="text-right text-sm text-muted">
                    {tokens(position.yes)} YES
                    <br />
                    {tokens(position.no)} NO
                    <br />
                    {money(position.value)} mUSDC
                  </p>
                </div>
              </Link>
            ))}
            {!loading && positions.length === 0 ? (
              <p className="text-muted">No YES or NO tokens yet. A 5 mUSDC trade is enough to put one here.</p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
