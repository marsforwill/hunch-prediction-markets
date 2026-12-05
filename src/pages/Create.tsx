import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { tradeError } from "../lib/chain";
import { byteLength } from "../lib/format";
import { useTitle } from "../lib/hooks";
import { useMarkets } from "../lib/markets";
import { useSession } from "../lib/session";

const DURATIONS = [
  { label: "6 hours", hours: 6 },
  { label: "1 day", hours: 24 },
  { label: "3 days", hours: 72 },
  { label: "7 days", hours: 168 },
];

export function Create() {
  useTitle("New market");
  const session = useSession();
  const { remember, refresh } = useMarkets();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [hours, setHours] = useState(24);
  const [price, setPrice] = useState(50);
  const [liquidity, setLiquidity] = useState(25);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const bytes = byteLength(name.trim());
  const lowSol = (session.balances?.sol ?? 0) < 0.04;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!session.client) {
      session.setConnectOpen(true);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const created = await session.client.send.createMarket({
        name: name.trim(),
        durationSecs: Math.max(300, Math.round(hours * 3600)),
        initialPriceBps: price * 100,
        depositUsdc: liquidity,
      });
      remember(created.marketPda);
      await refresh();
      navigate(`/market/${created.marketPda}`);
    } catch (error) {
      setMessage(tradeError(error));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <p className="eyebrow">You become the resolver</p>
      <h1 className="serif mt-2 text-5xl">Open a market</h1>
      <p className="mt-3 text-muted">
        A question, a clock, and opening liquidity. After the end time, come back and settle YES or NO. Creating one needs about 0.05 SOL for rent, plus the mUSDC you deposit.
      </p>
      {!session.publicKey ? (
        <button type="button" className="btn btn-ink mt-6" onClick={() => session.setConnectOpen(true)}>
          Connect to create
        </button>
      ) : (
        <form className="panel mt-6 grid gap-4" onSubmit={(event) => void submit(event)}>
          <label className="grid gap-1 text-sm">
            Question
            <input className="field" maxLength={64} value={name} onChange={(event) => setName(event.target.value)} placeholder="Will SOL close green tomorrow?" required />
            <span className="text-muted">{bytes}/64 bytes</span>
          </label>
          <label className="grid gap-1 text-sm">
            Ends in
            <select className="field" value={hours} onChange={(event) => setHours(Number(event.target.value))}>
              {DURATIONS.map((option) => (
                <option key={option.hours} value={option.hours}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Starting YES price · {price}¢
            <input type="range" min={10} max={90} value={price} onChange={(event) => setPrice(Number(event.target.value))} />
          </label>
          <label className="grid gap-1 text-sm">
            Opening liquidity (mUSDC)
            <input className="field" type="number" min={1} step={1} value={liquidity} onChange={(event) => setLiquidity(Number(event.target.value))} />
          </label>
          {lowSol ? (
            <p className="text-sm text-no">
              This wallet has {session.balances?.sol.toFixed(4)} SOL. The devnet quick wallet is funded to trade, not to open a market. Use Phantom or Solflare with about 0.05 SOL.
            </p>
          ) : null}
          <button className="btn btn-ink" type="submit" disabled={busy || bytes < 1 || bytes > 64 || lowSol || liquidity < 1}>
            {busy ? "Creating…" : "Create on devnet"}
          </button>
          {message ? <p className="text-sm">{message}</p> : null}
        </form>
      )}
    </div>
  );
}
