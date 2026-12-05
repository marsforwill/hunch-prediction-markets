/**
 * Devnet-only quick wallet, adapted from the pm-AMM burner kit.
 * The secret stays in localStorage. Never use this pattern with real funds.
 */
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
  type Commitment,
} from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import bs58 from "bs58";
import { COLLATERAL_MINT, FAUCET_URL, PROGRAM_ID, RPC_URL } from "../config";
import { connection as sharedConnection, readWalletBalances, requestFaucet } from "./chain";

const STORAGE_KEY = "hunch-devnet-wallet";

export function connectionFor(rpc = RPC_URL, commitment: Commitment = "confirmed"): Connection {
  if (rpc === RPC_URL) return sharedConnection;
  return new Connection(rpc, commitment);
}

export function loadOrCreateBurner(): Keypair {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(bs58.decode(saved));
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  const keypair = Keypair.generate();
  localStorage.setItem(STORAGE_KEY, bs58.encode(keypair.secretKey));
  return keypair;
}

export function resetBurner(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function exportBurner(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function burnerWallet(keypair: Keypair) {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([keypair]);
    else tx.partialSign(keypair);
    return tx;
  };
  return {
    publicKey: keypair.publicKey,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => sign(tx),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs.map(sign),
  };
}

export function burnerClient(keypair: Keypair, connection: Connection = sharedConnection): PmAmmClient {
  const provider = new AnchorProvider(connection, burnerWallet(keypair), { commitment: "confirmed" });
  return PmAmmClient.fromProvider(provider, PROGRAM_ID, COLLATERAL_MINT);
}

export async function fundBurner(owner: PublicKey) {
  return requestFaucet(owner, "player");
}

export async function ensureBurnerFunded(owner: PublicKey) {
  const before = await readWalletBalances(owner);
  if (before.usdc >= 10 && before.sol >= 0.003) {
    return { balances: before, fund: null as Awaited<ReturnType<typeof fundBurner>> | null };
  }
  const fund = await fundBurner(owner);
  const balances = fund.ok ? await readWalletBalances(owner) : before;
  return { balances, fund };
}

export { FAUCET_URL };
