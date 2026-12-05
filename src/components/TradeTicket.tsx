import { useEffect, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import {
  quoteTrade,
  readOutcomeBalances,
  swapDirection,
  tradeError,
  txUrl,
  type MarketView,
  type Side,
  type TradeMode,
} from "../lib/chain";
import { centsLabel, money, tokens } from "../lib/format";
import { useSession } from "../lib/session";

const PRESETS = [5, 10, 25];

export function TradeTicket({ market, onDone }: { market: MarketView; onDone: () => Promise<void> }) {
  const session = useSession();
  const [mode, setMode] = useState<TradeMode>("buy");
  const [side, setSide] = useState<Side>("yes");
  const [amount, setAmount] = useState("10");
  const [holdings, setHoldings] = useState({ yes: 0, no: 0 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(() => {
    if (!session.publicKey) {
      setHoldings({ yes: 0, no: 0 });
      return;
    }
    let cancel = false;
    readOutcomeBalances(session.publicKey, market).then((next) => {
      if (!cancel) setHoldings(next);
    });
    return () => {
      cancel = true;
    };
  }, [session.publicKey, market, session.balances?.usdc]);

  const human = Number(amount);
  const quote = useMemo(
    () => (Number.isFinite(human) && human > 0 ? quoteTrade(market.curve, mode, side, human) : null),
    [market.curve, mode, side, human],
  );

  const balance = mode === "buy" ? (session.balances?.usdc ?? 0) : side === "yes" ? holdings.yes : holdings.no;
  const unit = mode === "buy" ? "mUSDC" : side === "yes" ? "YES" : "NO";
  const tooBig = Number.isFinite(human) && human > balance + 1e-9;
  const needsSol = (session.balances?.sol ?? 0) < 0.001;

  async function submit() {
    if (!session.client || !session.publicKey) {
      session.setConnectOpen(true);
      return;
    }
    if (!quote) return;
    setBusy(true);
    setMessage(null);
    setSignature(null);
    try {
      const sig = await session.client.send.swap(
        new PublicKey(market.pda),
        swapDirection(mode, side),
        quote.inputMicro,
        quote.minOutputMicro,
      );
      setSignature(sig);
      setMessage(mode === "buy" ? `Bought ${side.toUpperCase()}.` : `Sold ${side.toUpperCase()}.`);
      await session.refreshBalances();
      await onDone();
      const next = await readOutcomeBalances(session.publicKey, market);
      setHoldings(next);
    } catch (error) {
      setMessage(tradeError(error));
    } finally {
      setBusy(false);
    }
  }

  const received = quote ? quote.outputMicro / 1_000_000 : 0;
  const receivedUnit = mode === "buy" ? side.toUpperCase() : "mUSDC";

  return (
    <div className="ticket">
      <div className="mb-3 flex gap-2">
        {(["yes", "no"] as Side[]).map((choice) => (
          <button
            key={choice}
            type="button"
            onClick={() => setSide(choice)}
            className={`flex-1 rounded-2xl px-3 py-3 text-left ${
              side === choice
                ? choice === "yes"
                  ? "bg-lime text-ink"
                  : "bg-[#c4452d] text-white"
                : "bg-[#2a261f] text-[#d9d0c3]"
            }`}
          >
            <span className="block text-xs tracking-[0.14em] uppercase">{choice}</span>
            <span className="serif block text-3xl leading-none">{centsLabel(choice === "yes" ? market.price : 1 - market.price)}</span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex gap-2 text-sm">
        {(["buy", "sell"] as TradeMode[]).map((choice) => (
          <button
            key={choice}
            type="button"
            onClick={() => setMode(choice)}
            className={`rounded-full px-3 py-1 ${mode === choice ? "bg-[#f6f1e7] text-ink" : "text-[#b7ad9f]"}`}
          >
            {choice === "buy" ? "Buy" : "Sell"}
          </button>
        ))}
      </div>
      <label className="mb-1 block text-xs tracking-[0.12em] text-[#b7ad9f] uppercase" htmlFor="amount">
        Amount in {unit}
      </label>
      <input
        id="amount"
        className="field"
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <div className="mt-2 flex gap-2">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" className="rounded-full bg-[#2a261f] px-3 py-1 text-sm" onClick={() => setAmount(String(preset))}>
            {preset}
          </button>
        ))}
        <button
          type="button"
          className="rounded-full bg-[#2a261f] px-3 py-1 text-sm"
          onClick={() => setAmount(String(Math.floor(balance * 100) / 100))}
        >
          Max
        </button>
      </div>
      <p className="mt-3 text-sm text-[#d9d0c3]">
        Balance {tokens(balance)} {unit}
        {holdings.yes > 0 || holdings.no > 0 ? ` · ${tokens(holdings.yes)} YES · ${tokens(holdings.no)} NO` : ""}
      </p>
      {quote ? (
        <p className="mt-3 text-sm leading-relaxed text-[#f6f1e7]">
          About {tokens(received)} {receivedUnit}
          {mode === "buy" ? `. If ${side.toUpperCase()} wins, that claims ${tokens(received)} mUSDC.` : "."} Fee{" "}
          {money(quote.feeMicro / 1_000_000)} mUSDC. Slippage {mode === "buy" ? "2%" : "3%"}.
          {mode === "buy" ? ` Pool moves to about ${centsLabel(quote.priceAfter)} YES.` : ""}
        </p>
      ) : (
        <p className="mt-3 text-sm text-[#b7ad9f]">Enter an amount the pool can fill.</p>
      )}
      <button
        type="button"
        className="btn btn-lime mt-4 w-full"
        disabled={busy || (session.client ? !quote || tooBig || needsSol || human < 1 : false)}
        onClick={() => void submit()}
      >
        {busy
          ? "Sending…"
          : !session.client
            ? "Connect to trade"
            : needsSol
              ? "Need devnet SOL for fees"
              : tooBig
                ? "Amount is over your balance"
                : `${mode === "buy" ? "Buy" : "Sell"} ${side.toUpperCase()}`}
      </button>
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
