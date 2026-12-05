# Hunch — submission notes

Paste the sections below into the hackathon form. Facts only. No traction numbers, because there are none.

## Project name

Hunch

## One-paragraph pitch

Hunch is a yes/no desk for questions that resolve in hours or days. Existing Solana prediction markets are often built for protocol operators. Hunch is the screen a normal wallet user wants: a question, a price in cents, and one button to buy YES or NO. Every trade, new market, and claim goes through PREDICT Spark's pm-AMM on Solana devnet, so the price is a real pool instead of a number in a database.

## Longer description

People will take a side on something that settles this week if the product is as short as the question. Hunch is that product. You land on a desk of live markets, connect Phantom or Solflare on devnet (or a browser devnet wallet), and buy or sell outcome tokens. The cents on the card are the pm-AMM's YES price. When the clock ends, the market creator settles YES or NO and winners redeem one token for one mock USDC.

It belongs on Solana because a position is a token account and a trade is one transaction, cheap enough that a small hunch is worth making. It uses the pm-AMM, not an order book or a constant-product pool, because that curve is the one designed for outcome tokens: liquidity sits around 50% and steps down as expiry gets close, so a new short-horizon question can be traded without a professional market maker.

Hunch was built entirely during this hackathon on top of the existing pm-AMM program and TypeScript SDK. The program was not forked or mocked. On devnet, Hunch created six open questions (SOL, BTC, a Solana client headline, JUP volume, and the hackathon's own submission count) plus a five-minute market that was bought, resolved YES, and claimed. A judge can trade the open markets without creating one first. The desk also shows liquid third-party pm-AMM markets.

## What's new / built during the hackathon

The whole product: the web app, Phantom and Solflare connect, the devnet wallet, quotes, the desk, create, resolve, and claim. The pm-AMM program and SDK are pre-existing open source. No earlier version of Hunch existed.

## Demo steps

1. Clone the repo, `npm install`, `npm run dev`, open http://localhost:5173. The chain is Solana devnet.
2. In Phantom or Solflare, switch to Devnet and connect. Or click Connect → Use a devnet wallet.
3. Get mock USDC from the faucet button in the wallet menu. Fees need a little devnet SOL. The public RPC airdrop is closed. https://faucet.solana.com works for a person. The in-app faucet may send mUSDC only, because its SOL drip was paused.
4. Open "Will SOL close green on Dec 9?" Buy 10 YES. The price moves. Portfolio shows the tokens.
5. Optional: New market, if the wallet has about 0.05 SOL. After the clock, that same wallet settles and claims. A finished example, "Settlement drill: resolves YES", is already settled on devnet.

## Links

- Repo: https://github.com/marsforwill/hunch-prediction-markets
- pm-AMM docs: https://predict-pm-amm.dev
- Program: https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet
- Example market (SOL above $140): https://solscan.io/account/BY2NooUeYJxBmBAk4aXBEpq52g3tmuMJiVYuazbanVw4?cluster=devnet
- Live demo URL: none. `npm run build` produces a static site, and a Pages workflow is in the repo, but GitHub Pages is still off. This environment cannot enable it: the Pages API returns 403 (`Resource not accessible by integration`), and the Actions deploy then fails with 404 until Pages is turned on in the repository settings. `npm run dev` trades real devnet state.

## PREDICT Spark pm-AMM track

Yes. Enter it.

The pm-AMM is the trading engine, not a side feature and not a mock. Create, swap, resolve, and claim are SDK calls against program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on devnet. Working transactions are listed in the README. The repo is open source (MIT).

## Open source

Yes. MIT. Third-party code: `@pm-amm/sdk` and the Solana wallet adapter, used as dependencies.
