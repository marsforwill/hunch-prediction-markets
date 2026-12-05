import { Connection, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import {
  PmAmmClient,
  SWAP_FEE_BPS,
  decodeName,
  mapAnchorError,
  solscanAccountUrl,
  solscanTxUrl,
  type MarketAccount,
  type SwapDirection,
} from "@pm-amm/sdk";
import { estimateSwapOutput, i80f48ToNumber, poolValue, priceFromReserves } from "@pm-amm/sdk/math";
import { CLUSTER, COLLATERAL_MINT, DESK, FAUCET_URL, PROGRAM_ID, RPC_URL, type DeskMarket } from "../config";

export const connection = new Connection(RPC_URL, "confirmed");

let readClient: PmAmmClient | null = null;

export function getReadClient(): PmAmmClient {
  if (!readClient) {
    readClient = PmAmmClient.readOnly(connection, PROGRAM_ID, COLLATERAL_MINT);
  }
  return readClient;
}

export type Curve = {
  lEff: number;
  reserveYes: number;
  reserveNo: number;
};

export type MarketView = {
  pda: string;
  marketId: string;
  name: string;
  authority: string;
  endTs: number;
  startTs: number;
  price: number;
  poolUsdc: number;
  resolved: boolean;
  winningSide: number;
  yesMint: string;
  noMint: string;
  category: string;
  blurb: string;
  featured: boolean;
  curve: Curve;
};

export type TradeMode = "buy" | "sell";
export type Side = "yes" | "no";

export type Quote = {
  inputMicro: number;
  outputMicro: number;
  minOutputMicro: number;
  priceBefore: number;
  priceAfter: number;
  feeMicro: number;
};

const catalog = new Map<string, DeskMarket>(DESK.markets.map((market) => [market.pda, market]));

function asNumber(value: { toNumber?: () => number; toString: () => string } | number): number {
  if (typeof value === "number") return value;
  try {
    return value.toNumber ? value.toNumber() : Number(value.toString());
  } catch {
    return Number(value.toString());
  }
}

function clampPrice(price: number): number {
  if (!Number.isFinite(price)) return 0.5;
  return Math.min(0.99, Math.max(0.01, price));
}

/** Reserves on the account are from the last accrual. Swaps accrue first, so quotes use L_eff at now. */
export function curveNow(account: MarketAccount, nowSecs = Math.floor(Date.now() / 1000)): Curve & { price: number; poolUsdc: number } {
  const lZero = i80f48ToNumber(account.lZero);
  const endTs = asNumber(account.endTs);
  const last = asNumber(account.lastAccrualTs);
  const lEff = lZero * Math.sqrt(Math.max(endTs - nowSecs, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - last, 1));
  const scale = lLast > 0 ? lEff / lLast : 1;
  const reserveYes = i80f48ToNumber(account.reserveYes) * scale;
  const reserveNo = i80f48ToNumber(account.reserveNo) * scale;
  const price = lEff > 0 ? clampPrice(priceFromReserves(reserveYes, reserveNo, lEff)) : 0.5;
  const poolUsdc = poolValue(price, lEff) / 1_000_000;
  return { lEff, reserveYes, reserveNo, price, poolUsdc };
}

export function toView(pda: string, account: MarketAccount): MarketView {
  const meta = catalog.get(pda);
  const curve = curveNow(account);
  const resolved = account.resolved;
  const price = resolved ? (account.winningSide === 1 ? 1 : account.winningSide === 2 ? 0 : curve.price) : curve.price;
  return {
    pda,
    marketId: account.marketId.toString(),
    name: decodeName(account.name) || meta?.name || "Untitled market",
    authority: account.authority.toBase58(),
    endTs: asNumber(account.endTs),
    startTs: asNumber(account.startTs),
    price,
    poolUsdc: Number.isFinite(curve.poolUsdc) ? curve.poolUsdc : 0,
    resolved,
    winningSide: account.winningSide,
    yesMint: account.yesMint.toBase58(),
    noMint: account.noMint.toBase58(),
    category: meta?.category ?? "Market",
    blurb: meta?.blurb ?? "A binary market on the pm-AMM. YES redeems 1 mUSDC if it wins.",
    featured: Boolean(meta),
    curve: { lEff: curve.lEff, reserveYes: curve.reserveYes, reserveNo: curve.reserveNo },
  };
}

export function sortDesk(markets: MarketView[]): MarketView[] {
  const order = new Map(DESK.markets.map((market, index) => [market.pda, index]));
  return [...markets].sort((a, b) => {
    const aFeatured = order.has(a.pda) ? 0 : 1;
    const bFeatured = order.has(b.pda) ? 0 : 1;
    if (aFeatured !== bFeatured) return aFeatured - bFeatured;
    if (aFeatured === 0) return (order.get(a.pda) ?? 0) - (order.get(b.pda) ?? 0);
    if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
    return a.endTs - b.endTs;
  });
}

export async function fetchViews(pdas: string[]): Promise<MarketView[]> {
  const unique = [...new Set(pdas.filter(Boolean))];
  if (unique.length === 0) return [];
  const keys = unique.map((pda) => new PublicKey(pda));
  const rows = await getReadClient().program.account.market.fetchMultiple(keys);
  const views: MarketView[] = [];
  rows.forEach((account, index) => {
    if (!account) return;
    views.push(toView(keys[index].toBase58(), account as MarketAccount));
  });
  return views;
}

export async function discoverMarkets(limit = 40): Promise<MarketView[]> {
  const all = await getReadClient().fetchAllMarkets();
  const now = Math.floor(Date.now() / 1000);
  const open = all
    .filter((row) => row.account.collateralMint.equals(COLLATERAL_MINT))
    .map((row) => toView(row.publicKey.toBase58(), row.account))
    .filter((market) => market.name && !market.resolved && market.endTs > now && market.poolUsdc > 20);
  open.sort((a, b) => b.poolUsdc - a.poolUsdc);
  return open.slice(0, limit);
}

export function swapDirection(mode: TradeMode, side: Side): SwapDirection {
  if (mode === "buy") return side === "yes" ? "usdcToYes" : "usdcToNo";
  return side === "yes" ? "yesToUsdc" : "noToUsdc";
}

/** Fee-aware quote. Buys use the SDK curve on the post-fee input. Sells invert that buy. */
export function quoteTrade(curve: Curve, mode: TradeMode, side: Side, humanAmount: number): Quote | null {
  const micro = Math.floor(humanAmount * 1_000_000);
  if (micro <= 0 || curve.lEff <= 0) return null;
  const priceBefore = clampPrice(priceFromReserves(curve.reserveYes, curve.reserveNo, curve.lEff));
  const keep = 10_000 - SWAP_FEE_BPS;
  if (mode === "buy") {
    const netIn = Math.floor((micro * keep) / 10_000);
    const estimate = estimateSwapOutput(curve.reserveYes, curve.reserveNo, curve.lEff, netIn, side);
    const outputMicro = Math.max(0, Math.floor(estimate.output));
    if (outputMicro <= 0) return null;
    return {
      inputMicro: micro,
      outputMicro,
      minOutputMicro: Math.floor(outputMicro * 0.98),
      priceBefore,
      priceAfter: clampPrice(estimate.priceAfter),
      feeMicro: micro - netIn,
    };
  }
  // A sell is the reverse of a buy: find the post-fee USDC that would buy these tokens, then take the 2% fee off that USDC.
  const netIn = usdcInForTokens(curve, side, micro);
  const outputMicro = Math.floor((netIn * keep) / 10_000);
  if (outputMicro <= 0) return null;
  return {
    inputMicro: micro,
    outputMicro,
    minOutputMicro: Math.max(1, Math.floor(outputMicro * 0.97)),
    priceBefore,
    priceAfter: priceBefore,
    feeMicro: Math.floor(netIn - outputMicro),
  };
}

function usdcInForTokens(curve: Curve, side: Side, tokenMicro: number): number {
  const quoteAt = (usdc: number) =>
    estimateSwapOutput(curve.reserveYes, curve.reserveNo, curve.lEff, usdc, side).output;
  let lo = 0;
  let hi = Math.max(tokenMicro, 1_000_000);
  for (let i = 0; i < 24 && quoteAt(hi) < tokenMicro; i += 1) {
    hi *= 2;
    if (hi > 1e15) break;
  }
  for (let i = 0; i < 42; i += 1) {
    const mid = (lo + hi) / 2;
    if (quoteAt(mid) < tokenMicro) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function tradeError(error: unknown): string {
  const mapped = mapAnchorError(error);
  if (mapped?.msg) return mapped.msg;
  if (mapped?.name) return mapped.name;
  if (error instanceof Error) {
    const line = error.message.split("\n").find((part) => part.trim().length > 0) ?? error.message;
    return line.length > 240 ? `${line.slice(0, 240)}…` : line;
  }
  return "The transaction failed.";
}

export function txUrl(signature: string): string {
  return solscanTxUrl(signature, CLUSTER);
}

export function accountUrl(address: string): string {
  return solscanAccountUrl(address, CLUSTER);
}

export async function readWalletBalances(owner: PublicKey): Promise<{ sol: number; usdc: number }> {
  const ata = getAssociatedTokenAddressSync(COLLATERAL_MINT, owner);
  const [lamports, usdc] = await Promise.all([
    connection.getBalance(owner),
    connection
      .getTokenAccountBalance(ata)
      .then((balance) => Number(balance.value.uiAmount ?? 0))
      .catch(() => 0),
  ]);
  return { sol: lamports / 1_000_000_000, usdc };
}

export async function readOutcomeBalances(owner: PublicKey, market: MarketView): Promise<{ yes: number; no: number }> {
  const read = async (mint: string) => {
    const ata = getAssociatedTokenAddressSync(new PublicKey(mint), owner);
    try {
      const balance = await connection.getTokenAccountBalance(ata);
      return Number(balance.value.uiAmount ?? 0);
    } catch {
      return 0;
    }
  };
  const [yes, no] = await Promise.all([read(market.yesMint), read(market.noMint)]);
  return { yes, no };
}

export type Position = {
  market: MarketView;
  yes: number;
  no: number;
  value: number;
};

export async function readPositions(owner: PublicKey, markets: MarketView[]): Promise<Position[]> {
  const accounts = await connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID });
  const byMint = new Map<string, number>();
  for (const account of accounts.value) {
    const info = account.account.data.parsed.info as { mint: string; tokenAmount: { uiAmount: number | null } };
    byMint.set(info.mint, Number(info.tokenAmount.uiAmount ?? 0));
  }
  return markets
    .map((market) => {
      const yes = byMint.get(market.yesMint) ?? 0;
      const no = byMint.get(market.noMint) ?? 0;
      const value = markValue(market, yes, no);
      return { market, yes, no, value };
    })
    .filter((position) => position.yes > 0.000001 || position.no > 0.000001);
}

export function markValue(market: MarketView, yes: number, no: number): number {
  if (market.resolved) {
    if (market.winningSide === 1) return yes;
    if (market.winningSide === 2) return no;
    return 0;
  }
  return yes * market.price + no * (1 - market.price);
}

export async function requestFaucet(
  owner: PublicKey,
  role?: "player",
): Promise<{ ok: boolean; message: string; signature?: string }> {
  try {
    const response = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: owner.toBase58(), ...(role ? { role } : {}) }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
      amount?: number;
      sol?: number;
      solSkipped?: string;
      signature?: string;
    };
    if (!response.ok) {
      return { ok: false, message: body.error || `The faucet returned ${response.status}.` };
    }
    if (body.signature) {
      await connection.confirmTransaction(body.signature, "confirmed").catch(() => undefined);
    }
    const solNote =
      body.sol && body.sol > 0
        ? ` and ${body.sol} SOL`
        : body.solSkipped === "reserve"
          ? ". Its SOL drip is paused, so fees still need devnet SOL from a faucet."
          : "";
    return {
      ok: true,
      message: `Faucet sent ${body.amount ?? 1000} mUSDC${solNote}`,
      signature: body.signature,
    };
  } catch (error) {
    return { ok: false, message: tradeError(error) };
  }
}
