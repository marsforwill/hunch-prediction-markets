/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SOLANA_RPC?: string;
  readonly VITE_PM_AMM_PROGRAM_ID?: string;
  readonly VITE_COLLATERAL_MINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
