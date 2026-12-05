import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@anchor-lang/core";
import { Keypair, type PublicKey, type Transaction, type VersionedTransaction } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { COLLATERAL_MINT, PROGRAM_ID } from "../config";
import { readWalletBalances, requestFaucet } from "./chain";
import { burnerClient, ensureBurnerFunded, loadOrCreateBurner, resetBurner } from "./burner";

type Kind = "phantom" | "solflare" | "devnet" | null;
type DevnetStatus = "idle" | "funding" | "ready" | "error";

type SessionValue = {
  publicKey: PublicKey | null;
  client: PmAmmClient | null;
  kind: Kind;
  balances: { sol: number; usdc: number } | null;
  devnetStatus: DevnetStatus;
  notice: string | null;
  connectOpen: boolean;
  setConnectOpen: (open: boolean) => void;
  startDevnet: () => void;
  resetDevnet: () => void;
  refreshBalances: () => Promise<void>;
  fundActiveWallet: () => Promise<string>;
  disconnectWallet: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

function adapterWallet(
  publicKey: PublicKey,
  signTransaction: <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>,
  signAllTransactions?: <T extends Transaction | VersionedTransaction>(txs: T[]) => Promise<T[]>,
) {
  return {
    publicKey,
    signTransaction,
    signAllTransactions:
      signAllTransactions ??
      (async <T extends Transaction | VersionedTransaction>(txs: T[]) => {
        const signed: T[] = [];
        for (const tx of txs) signed.push(await signTransaction(tx));
        return signed;
      }),
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [devnetKey, setDevnetKey] = useState<Keypair | null>(null);
  const [balances, setBalances] = useState<{ sol: number; usdc: number } | null>(null);
  const [devnetStatus, setDevnetStatus] = useState<DevnetStatus>("idle");
  const [notice, setNotice] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);

  const adapterClient = useMemo(() => {
    if (!wallet.publicKey || !wallet.signTransaction) return null;
    const provider = new AnchorProvider(
      connection,
      adapterWallet(wallet.publicKey, wallet.signTransaction, wallet.signAllTransactions),
      { commitment: "confirmed" },
    );
    return PmAmmClient.fromProvider(provider, PROGRAM_ID, COLLATERAL_MINT);
  }, [connection, wallet.publicKey, wallet.signTransaction, wallet.signAllTransactions]);

  const devnetPm = useMemo(() => (devnetKey ? burnerClient(devnetKey) : null), [devnetKey]);
  const usingWallet = Boolean(wallet.connected && wallet.publicKey);
  const publicKey = usingWallet ? wallet.publicKey : (devnetKey?.publicKey ?? null);
  const client = usingWallet ? adapterClient : devnetPm;
  const kind: Kind = usingWallet
    ? wallet.wallet?.adapter.name === "Solflare"
      ? "solflare"
      : "phantom"
    : devnetKey
      ? "devnet"
      : null;

  const refreshBalances = useCallback(async () => {
    if (!publicKey) {
      setBalances(null);
      return;
    }
    setBalances(await readWalletBalances(publicKey));
  }, [publicKey]);

  useEffect(() => {
    if (!devnetKey) return;
    let cancel = false;
    setDevnetStatus("funding");
    ensureBurnerFunded(devnetKey.publicKey)
      .then(async ({ balances: funded, fund }) => {
        if (cancel) return;
        const latest = funded;
        if (!usingWallet) setBalances(latest);
        if (fund && !fund.ok && latest.usdc === 0 && latest.sol === 0) {
          setDevnetStatus("error");
          setNotice(fund.message);
          return;
        }
        setDevnetStatus("ready");
        if (latest.sol < 0.001) {
          setNotice("mUSDC is in this devnet wallet. It still needs a little SOL for fees — the faucet's SOL drip is paused.");
        } else if (!usingWallet) {
          setNotice(fund?.message ?? null);
        }
      })
      .catch((error: unknown) => {
        if (cancel) return;
        setDevnetStatus("error");
        setNotice(error instanceof Error ? error.message : "Could not fund the devnet wallet.");
      });
    return () => {
      cancel = true;
    };
  }, [devnetKey, usingWallet]);

  useEffect(() => {
    if (!usingWallet || !wallet.publicKey) return;
    let cancel = false;
    readWalletBalances(wallet.publicKey).then((next) => {
      if (!cancel) setBalances(next);
    });
    return () => {
      cancel = true;
    };
  }, [usingWallet, wallet.publicKey]);

  useEffect(() => {
    if (!publicKey) return;
    const id = window.setInterval(() => {
      if (!document.hidden) void refreshBalances();
    }, 25_000);
    return () => window.clearInterval(id);
  }, [publicKey, refreshBalances]);

  const startDevnet = useCallback(() => {
    setNotice(null);
    setDevnetKey(loadOrCreateBurner());
    setConnectOpen(false);
  }, []);

  const resetDevnetWallet = useCallback(() => {
    resetBurner();
    setDevnetKey(null);
    setDevnetStatus("idle");
    if (!usingWallet) setBalances(null);
    setNotice(null);
  }, [usingWallet]);

  const fundActiveWallet = useCallback(async () => {
    if (!publicKey) return "Connect a wallet first.";
    const result = await requestFaucet(publicKey, kind === "devnet" ? "player" : undefined);
    await refreshBalances();
    setNotice(result.message);
    return result.message;
  }, [publicKey, kind, refreshBalances]);

  const disconnectWallet = useCallback(async () => {
    if (wallet.connected) await wallet.disconnect();
  }, [wallet]);

  const value = useMemo<SessionValue>(
    () => ({
      publicKey,
      client,
      kind,
      balances,
      devnetStatus,
      notice,
      connectOpen,
      setConnectOpen,
      startDevnet,
      resetDevnet: resetDevnetWallet,
      refreshBalances,
      fundActiveWallet,
      disconnectWallet,
    }),
    [
      publicKey,
      client,
      kind,
      balances,
      devnetStatus,
      notice,
      connectOpen,
      startDevnet,
      resetDevnetWallet,
      refreshBalances,
      fundActiveWallet,
      disconnectWallet,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
