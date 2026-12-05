import { useMemo, type ComponentType, type ReactNode } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { RPC_URL } from "./config";
import { Shell } from "./components/Shell";
import { MarketsProvider } from "./lib/markets";
import { SessionProvider } from "./lib/session";
import { Browse } from "./pages/Browse";
import { Create } from "./pages/Create";
import { Home } from "./pages/Home";
import { MarketPage } from "./pages/MarketPage";
import { Portfolio } from "./pages/Portfolio";

export default function App() {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet })],
    [],
  );

  const Connection = ConnectionProvider as unknown as ComponentType<{
    endpoint: string;
    children?: ReactNode;
  }>;
  const Wallets = WalletProvider as unknown as ComponentType<{
    wallets: typeof wallets;
    autoConnect?: boolean;
    children?: ReactNode;
  }>;

  return (
    <Connection endpoint={RPC_URL}>
      <Wallets wallets={wallets} autoConnect>
        <SessionProvider>
          <MarketsProvider>
            <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "") || undefined}>
              <Shell>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/markets" element={<Browse />} />
                  <Route path="/market/:pda" element={<MarketPage />} />
                  <Route path="/portfolio" element={<Portfolio />} />
                  <Route path="/create" element={<Create />} />
                  <Route path="*" element={<Home />} />
                </Routes>
              </Shell>
            </BrowserRouter>
          </MarketsProvider>
        </SessionProvider>
      </Wallets>
    </Connection>
  );
}
