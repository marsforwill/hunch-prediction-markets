# Hunch

Short-horizon yes/no markets a normal Solana wallet can trade in a minute.

Hunch is a consumer web app for questions that resolve in hours or days. You connect a wallet, buy YES or NO, and the price on screen is the pool. It is built for the Solana Foundation hackathon **Perps and Prediction Markets** (submissions close 8 December 2026, 4:00pm ET).

## Who it's for

Someone who already has a Solana wallet and wants to take a side on something that settles this week, without learning an order book or a protocol dashboard.

## Why Solana

A trade is one transaction. The pool, the outcome tokens, and settlement live in a program, not in a database. Fees are small enough that a few dollars of conviction is worth expressing. Hunch uses that for questions with a clock, not for a perpetual exchange.

## Why the pm-AMM

Trading goes through [PREDICT Spark's pm-AMM](https://predict-pm-amm.dev), program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, on **Solana devnet**. This is the real program and the [`@pm-amm/sdk`](https://www.npmjs.com/package/@pm-amm/sdk) (0.2.0). It is not a mock.

An order book is empty until a market maker sits there. A constant-product pool is shaped for tokens that do not expire, so liquidity providers get run over as the deadline approaches. The pm-AMM (Paradigm, Moallemi & Robinson, 2024) concentrates liquidity around 50% and pulls it in as expiry nears, which matches a yes/no question. USDC-leg swaps pay a 2% fee, split between the protocol and the market creator. YES and NO together redeem 1:1 for the collateral. One winning token redeems for 1 unit of collateral.

## What you can do

- Browse a desk of live devnet markets, including six Hunch questions that stay open through judging week.
- Connect **Phantom** or **Solflare** (switch the wallet to Devnet), or start a devnet wallet in the browser.
- Buy and sell YES or NO. The quote is the pm-AMM curve, with the 2% fee included.
- See mUSDC, SOL, and your positions.
- Request devnet mUSDC from the pm-AMM faucet.
- Create a binary market. You become its resolver.
- After the clock, the creator settles YES or NO. Winners claim. Equal YES and NO can be redeemed early.

## Cluster and addresses

| | |
| --- | --- |
| Cluster | Solana devnet |
| RPC | `https://api.devnet.solana.com` (override with `VITE_SOLANA_RPC`) |
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Collateral | mock USDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 decimals) |
| Hunch seeding authority | `J89mBLbhPgBuwGXMRUFSnREYSz5sXgXsd1DEQ8afEpDP` |

That authority created the Hunch questions and is the only key that can settle them. The key is not in the repo.

Example markets:

| Question | Market account |
| --- | --- |
| Will SOL close green on Dec 9? | `Cq9autvexrALMwk9L3UQsPD4P2zJYtbazSwrNvtLdznX` |
| Will this hackathon pass 250 submissions? | `AUyJ5wfJnDFFTDiHye35G85PVHFrZp525Ek17pPVicVW` |
| Will a Solana client headline drop this week? | `14ftnex6fUfxgL5ureyKioHwoyCEY6Z2nwP3b8tVUjUd` |
| Will BTC hold above $90k through Dec 15? | `9cEnKx6FYNBC1GzS72U8vRravb651uY7DfhvDNxawtBm` |
| Will SOL trade above $140 before Dec 16? | `BY2NooUeYJxBmBAk4aXBEpq52g3tmuMJiVYuazbanVw4` |
| Will JUP set a daily volume high by Dec 17? | `HWT3WpB9inURG61qkH5xCwAn9Hus6oSMPnt848zNkL1B` |
| Settlement drill (already settled YES) | `2LfPE2JnsLLHfWXktKG9skmmGjt7eSyutSUr6oox9j1J` |

The desk also lists liquid third-party pm-AMM markets (SOL, BTC, ETH, gold levels) so there is something to trade even if a Hunch clock has passed.

Trades recorded while building this:

- Buy 8 mUSDC of YES on the SOL $140 market, price 56.0% → 57.7%. Tx `2a469hg16EbzvpbeNByPKK1bPKyW9HHUhRmdSWyZqBpVisGh5rJ6PWgXE67bajovPeCdm54PWqutX6rmorsXmQVv`
- Buy YES on "Will SOL close green on Dec 9?" (`Cq9autvexrALMwk9L3UQsPD4P2zJYtbazSwrNvtLdznX`), 5.5 mUSDC ≈ 10.15 YES. Tx `tFHY2FxjpUif8eTyuokP6U1UXXgX4pPvstkUwhZRwqtoL3rD5zW9zVJoiCvURmEQH7qZgZnhdSFYBLgj11BBuss`
- Sell YES on the same market. Tx `2ofmUQitZPARwdfi4JAGzu5S8U2FxXpE3G4oNgP6Vds2H8sA3TbNFBNt8xsnM5bphbVGHUmQivnwAZXKydofj2d6`
- Resolve the drill YES. Tx `2k2UL1TAPyDtBpe98gV46jcbMwXUckSrGXk9JKnCDbukKvBU4acC3DyWSjQBkFzrNuEUJw1RnQVrLT7R9PHSKNdH`
- Claim winnings. Tx `3TET16QYKK5KNz2X1LKv1PYgYzC7SWgXgJLMzCRsEuassd69ybJbRr1WZXbB1fs1eSw8XdqJZ4s6jqjJCEwotR2U`

Explorer links use `?cluster=devnet`.

## Architecture

```
browser (Vite + React)
  Phantom / Solflare via wallet-adapter
  or a devnet key in localStorage
        │
        ▼
@pm-amm/sdk  →  pm-AMM program on devnet
                 USDC vault, YES mint, NO mint
```

The app does not run its own chain program. Creating a market calls `send.createMarket`. A trade calls `send.swap`. Settlement calls `send.resolveMarket` and `send.claimWinnings`. Prices rescale reserves from the last accrual to now (`L_eff = L0 · √(T − t)`) before quoting, which is what the SDK docs require. Buys quote with `estimateSwapOutput` on the post-fee input. Sells invert that buy so the minimum out is not overstated.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. No API keys. Optional overrides are in `.env.example`.

```bash
npm run build    # typecheck + production bundle
npm run preview
```

`npm run seed` creates more demo markets from `scripts/.seed-wallet.json` (gitignored). Do not commit that file.

## Demo in 3 minutes

1. Open the app. The desk is already loaded from devnet.
2. In Phantom or Solflare, set the network to **Devnet**, then Connect. Or choose **Use a devnet wallet**.
3. Open the wallet menu and click **Get devnet mUSDC**. You also need a little SOL for fees. The public RPC airdrop is closed (`requestAirdrop` returns 410). A human can use https://faucet.solana.com. The pm-AMM faucet's own SOL drip was paused when this was built (its reserve was empty), so the in-app faucet may return mUSDC only.
4. Open **Will SOL close green on Dec 9?** Buy 10 YES. Approve the transaction. The price moves and Portfolio shows the tokens.
5. Optional: **New** creates a market if the wallet has about 0.05 SOL plus the opening mUSDC. After its clock, the same wallet settles it and claims.

## Built during this hackathon

All of Hunch: the web app, the wallet flow, quotes, the desk, market creation, and the devnet markets above. The pm-AMM program and SDK already existed. Hunch is the product on top of them. It is open source under the MIT license in this repo.

## Videos

Unlisted uploads on TheAIAuteur:

- Pitch: https://www.youtube.com/watch?v=YA0J3f4LRMY
- Technical: https://www.youtube.com/watch?v=ZPTOmY_4XPA

## Live demo

Expected URL: https://marsforwill.github.io/hunch-prediction-markets/

The owner has set GitHub Pages Source to GitHub Actions. A push to `main` runs `.github/workflows/pages.yml` and is meant to deploy the static build. As of 2026-12-05 20:28 Asia/Shanghai that URL returned GitHub Pages 404 ("Site not found").

`npm run build` produces a static `dist/`. Until a deploy is verified, use `npm run dev`. The chain side is already on public devnet, so a local session is a real trade, not a simulation.

## Known limits

- Devnet and mock USDC only. The same program id exists on mainnet with real USDC. Hunch does not point at it.
- The market creator settles the outcome. pm-AMM has no oracle, timelock, or dispute window. The app says so on every market.
- The devnet quick wallet stores its key in `localStorage`. That is play money. Do not use the pattern on mainnet.
- Public devnet RPC is rate-limited. The desk reads its known accounts in one call and refreshes about every 20 seconds.
- No price chart. There is no indexer. The number is the pool right now.
- Binary markets only. The program also has multi-outcome groups and commitment vaults. They are not in this UI.
- Creating a market needs roughly 0.05 SOL of rent. The quick wallet is funded to trade, not to open markets, when the SOL drip is paused.
- The pm-AMM program is upgradeable by its own authority and has not had a third-party audit. Those are the protocol's published limits.
