import { PublicKey } from "@solana/web3.js";
import desk from "./data/seeded.json";

export const CLUSTER = "devnet" as const;

export const RPC_URL =
  import.meta.env.VITE_SOLANA_RPC?.trim() || "https://api.devnet.solana.com";

export const PROGRAM_ID = new PublicKey(
  import.meta.env.VITE_PM_AMM_PROGRAM_ID?.trim() ||
    "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
);

export const COLLATERAL_MINT = new PublicKey(
  import.meta.env.VITE_COLLATERAL_MINT?.trim() ||
    "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);

export const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";

export const USDC_DECIMALS = 6;

export type DeskMarket = {
  key: string;
  pda: string;
  marketId: string;
  name: string;
  category: string;
  blurb: string;
  endTs: number;
  lifecycle?: boolean;
};

export const DESK = desk as {
  cluster: string;
  rpc: string;
  programId: string;
  collateralMint: string;
  authority: string;
  seededAt: string;
  source: string;
  markets: DeskMarket[];
};
