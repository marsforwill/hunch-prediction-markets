import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { useWallet } from "@solana/wallet-adapter-react";
import { PhantomWalletName } from "@solana/wallet-adapter-phantom";
import { SolflareWalletName } from "@solana/wallet-adapter-solflare";
import type { WalletName } from "@solana/wallet-adapter-base";
import { PROGRAM_ID } from "../config";
import { money, shortKey } from "../lib/format";
import { useSession } from "../lib/session";

const links = [
  { to: "/markets", label: "Markets" },
  { to: "/portfolio", label: "Portfolio" },
  { to: "/create", label: "New" },
];

export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const { wallets, wallet, select, connect, connecting, connected } = useWallet();
  const [pending, setPending] = useState<WalletName | null>(null);
  const [menu, setMenu] = useState(false);
  const [faucetNote, setFaucetNote] = useState<string | null>(null);

  useEffect(() => {
    if (!pending || !wallet || wallet.adapter.name !== pending || connected || connecting) return;
    setPending(null);
    void connect().catch((error: unknown) => {
      setFaucetNote(error instanceof Error ? error.message : "Wallet connection was cancelled.");
    });
  }, [pending, wallet, connected, connecting, connect]);

  function choose(name: WalletName) {
    setFaucetNote(null);
    if (wallet?.adapter.name === name) {
      void connect().catch((error: unknown) => {
        setFaucetNote(error instanceof Error ? error.message : "Wallet connection was cancelled.");
      });
      return;
    }
    setPending(name);
    select(name);
  }

  const phantom = wallets.find((entry) => entry.adapter.name === "Phantom");
  const solflare = wallets.find((entry) => entry.adapter.name === "Solflare");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="wrap flex items-center justify-between gap-4 py-3">
          <Link to="/" className="flex items-center gap-2 no-underline">
            <span className="inline-block h-3 w-3 rounded-sm bg-lime" aria-hidden />
            <span className="serif text-2xl leading-none tracking-[-0.03em]">Hunch</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) => (isActive ? "font-medium" : "text-muted")}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="relative">
            <button type="button" className="btn btn-ink !px-3.5 !py-2 text-sm" onClick={() => (session.publicKey ? setMenu((open) => !open) : session.setConnectOpen(true))}>
              {session.publicKey ? shortKey(session.publicKey.toBase58()) : "Connect"}
            </button>
            {menu && session.publicKey ? (
              <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-line bg-card p-3 text-sm shadow-lg">
                <p className="text-muted">{session.kind === "devnet" ? "Devnet wallet" : session.kind === "solflare" ? "Solflare" : "Phantom"}</p>
                <p className="mt-1 font-medium">{money(session.balances?.usdc ?? 0)} mUSDC</p>
                <p className="text-muted">{money(session.balances?.sol ?? 0, 4)} SOL</p>
                <button
                  type="button"
                  className="btn btn-line mt-3 w-full !py-2 text-sm"
                  onClick={() => void session.fundActiveWallet().then(setFaucetNote)}
                >
                  Get devnet mUSDC
                </button>
                {session.kind === "devnet" ? (
                  <button type="button" className="btn btn-line mt-2 w-full !py-2 text-sm" onClick={session.resetDevnet}>
                    Forget this devnet wallet
                  </button>
                ) : (
                  <button type="button" className="btn btn-line mt-2 w-full !py-2 text-sm" onClick={() => void session.disconnectWallet()}>
                    Disconnect
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <div className="border-b border-line">
        <p className="wrap py-2 text-sm text-muted">
          Solana devnet. In Phantom or Solflare, switch the network to Devnet before you sign. Prices are mock USDC.
        </p>
      </div>
      <main className="wrap py-8">{children}</main>
      <footer className="wrap border-t border-line py-8 text-sm text-muted">
        <p>
          Hunch trades the PREDICT pm-AMM on devnet. Program {shortKey(PROGRAM_ID.toBase58())}. Winning tokens redeem 1 for 1 mUSDC.
          The market creator settles the outcome. There is no oracle yet.
        </p>
      </footer>
      {session.connectOpen ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="connect-title">
          <div className="w-full max-w-md rounded-3xl bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Devnet</p>
                <h2 id="connect-title" className="serif mt-1 text-3xl">Connect a wallet</h2>
              </div>
              <button type="button" className="btn btn-line !px-3 !py-1" onClick={() => session.setConnectOpen(false)}>
                Close
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">Phantom and Solflare sign on devnet. The quick wallet is play money stored in this browser.</p>
            <div className="mt-4 grid gap-2">
              <button type="button" className="btn btn-ink w-full" onClick={() => choose(PhantomWalletName)} disabled={phantom?.readyState === "Unsupported"}>
                {phantom?.adapter.icon ? <img alt="" src={phantom.adapter.icon} className="h-5 w-5" /> : null}
                Phantom
              </button>
              <button type="button" className="btn btn-ink w-full" onClick={() => choose(SolflareWalletName)} disabled={solflare?.readyState === "Unsupported"}>
                {solflare?.adapter.icon ? <img alt="" src={solflare.adapter.icon} className="h-5 w-5" /> : null}
                Solflare
              </button>
              <button type="button" className="btn btn-lime w-full" onClick={session.startDevnet} disabled={session.devnetStatus === "funding"}>
                {session.devnetStatus === "funding" ? "Funding a devnet wallet…" : "Use a devnet wallet"}
              </button>
            </div>
            {faucetNote || session.notice ? <p className="mt-3 text-sm">{faucetNote || session.notice}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
