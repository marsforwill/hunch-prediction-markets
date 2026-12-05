/**
 * Create Hunch's demo markets on the public pm-AMM devnet deployment,
 * then buy and sell YES once so the repo records a real trade.
 *
 * The seeding key stays in scripts/.seed-wallet.json (gitignored) and is
 * copied to the bot store. Never print it and never commit it.
 */
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient, decodeName } = require("@pm-amm/sdk");
const { estimateSwapOutput, i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");

const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";
const WALLET_PATH = path.join(__dirname, ".seed-wallet.json");
const OUT_PATH = path.join(__dirname, "..", "src", "data", "seeded.json");
const BOT_COPY = "/cursor/stores/bot/hunch-devnet-seed.json";

const MARKETS = [
  {
    key: "settlement-drill",
    name: "Settlement drill: resolves YES",
    durationSecs: 300,
    initialPriceBps: 5000,
    depositUsdc: 40,
    category: "Demo",
    blurb: "A five-minute market used to prove resolve and claim on devnet. It may already be settled YES.",
    lifecycle: true,
  },
  {
    key: "sol-140",
    name: "Will SOL trade above $140 before Dec 16?",
    endIso: "2026-12-16T18:00:00.000Z",
    initialPriceBps: 5600,
    depositUsdc: 150,
    category: "Crypto",
    blurb: "A mid-December SOL level. The pool opens a little above even, and anyone can take the other side.",
  },
  {
    key: "submissions",
    name: "Will this hackathon pass 250 submissions?",
    endIso: "2026-12-12T21:00:00.000Z",
    initialPriceBps: 6200,
    depositUsdc: 100,
    category: "Solana",
    blurb: "Counted from the public hackathon page. Left open through judging week so a reviewer can still trade it.",
  },
  {
    key: "btc-90k",
    name: "Will BTC hold above $90k through Dec 15?",
    endIso: "2026-12-15T18:00:00.000Z",
    initialPriceBps: 6400,
    depositUsdc: 150,
    category: "Crypto",
    blurb: "A one-week hold, not a year-out macro bet. YES redeems only if the level is still intact at the clock.",
  },
  {
    key: "client-headline",
    name: "Will a Solana client headline drop this week?",
    endIso: "2026-12-13T18:00:00.000Z",
    initialPriceBps: 3800,
    depositUsdc: 80,
    category: "Tech",
    blurb: "Firedancer, Agave, or another client release that actually ships. Seeded as the underdog.",
  },
  {
    key: "jup-volume",
    name: "Will JUP set a daily volume high by Dec 17?",
    endIso: "2026-12-17T18:00:00.000Z",
    initialPriceBps: 4700,
    depositUsdc: 80,
    category: "Solana",
    blurb: "A short read on Solana's main swap venue. The pm-AMM price is the whole quote.",
  },
  {
    key: "sol-green",
    name: "Will SOL close green on Dec 9?",
    endIso: "2026-12-09T23:00:00.000Z",
    initialPriceBps: 5200,
    depositUsdc: 80,
    category: "Crypto",
    blurb: "The soonest desk market. Still open past the submission deadline.",
  },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadWallet() {
  if (fs.existsSync(WALLET_PATH)) {
    const secret = Uint8Array.from(JSON.parse(fs.readFileSync(WALLET_PATH, "utf8")));
    return Keypair.fromSecretKey(secret);
  }
  const kp = Keypair.generate();
  fs.mkdirSync(path.dirname(WALLET_PATH), { recursive: true });
  fs.writeFileSync(WALLET_PATH, JSON.stringify(Array.from(kp.secretKey)));
  fs.chmodSync(WALLET_PATH, 0o600);
  return kp;
}

function stashWalletCopy() {
  try {
    if (fs.existsSync(path.dirname(BOT_COPY))) {
      fs.copyFileSync(WALLET_PATH, BOT_COPY);
      fs.chmodSync(BOT_COPY, 0o600);
    }
  } catch (error) {
    console.log("wallet copy skipped:", error.message);
  }
}

function readOut() {
  if (!fs.existsSync(OUT_PATH)) return null;
  return JSON.parse(fs.readFileSync(OUT_PATH, "utf8"));
}

function writeOut(doc) {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(doc, null, 2) + "\n");
}

function blankDoc(authority) {
  return {
    cluster: "devnet",
    rpc: RPC,
    programId: PROGRAM_ID.toBase58(),
    collateralMint: USDC_MINT.toBase58(),
    authority,
    seededAt: new Date().toISOString(),
    markets: [],
    proof: null,
    settlement: null,
  };
}

async function retry(label, fn) {
  let last;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const msg = (error && error.message ? error.message : String(error)).split("\n")[0];
      const logs = error && error.logs ? error.logs.slice(-4).join(" | ") : "";
      console.log(`${label} attempt ${attempt} failed: ${msg} ${logs}`);
      await sleep(2500 * attempt);
    }
  }
  throw last;
}

function bn(value) {
  if (typeof value === "number") return value;
  if (value && typeof value.toNumber === "function") return value.toNumber();
  return Number(value);
}

function curve(account) {
  const now = Math.floor(Date.now() / 1000);
  const lZero = i80f48ToNumber(account.lZero);
  const endTs = bn(account.endTs);
  const last = bn(account.lastAccrualTs);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - last, 1));
  const scale = lLast > 0 ? lEff / lLast : 1;
  const reserveYes = i80f48ToNumber(account.reserveYes) * scale;
  const reserveNo = i80f48ToNumber(account.reserveNo) * scale;
  const price = lEff > 0 ? priceFromReserves(reserveYes, reserveNo, lEff) : 0.5;
  return { lEff, reserveYes, reserveNo, price };
}

function quoteBuyYes(account, humanUsdc) {
  const micro = Math.floor(humanUsdc * 1_000_000);
  const netIn = Math.floor((micro * 9800) / 10_000);
  const state = curve(account);
  const est = estimateSwapOutput(state.reserveYes, state.reserveNo, state.lEff, netIn, "yes");
  const output = Math.max(0, Math.floor(est.output));
  return {
    minOut: Math.floor(output * 0.97),
    output,
    price: state.price,
    priceAfter: est.priceAfter,
  };
}

function quoteSellYes(account, microIn) {
  const state = curve(account);
  const est = estimateSwapOutput(state.reserveYes, state.reserveNo, state.lEff, microIn, "no");
  const gross = Math.max(0, Math.floor(est.output));
  const output = Math.floor((gross * 9800) / 10_000);
  return { minOut: Math.floor(output * 0.97), output, price: state.price, priceAfter: est.priceAfter };
}

async function balances(connection, owner) {
  const sol = (await connection.getBalance(owner)) / LAMPORTS_PER_SOL;
  const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
  const usdcAta = getAssociatedTokenAddressSync(USDC_MINT, owner);
  let usdc = 0;
  try {
    const bal = await connection.getTokenAccountBalance(usdcAta);
    usdc = Number(bal.value.uiAmount ?? 0);
  } catch {
    usdc = 0;
  }
  return { sol, usdc };
}

async function fund(connection, owner) {
  const before = await balances(connection, owner);
  console.log(`balances before faucet: ${before.sol.toFixed(4)} SOL, ${before.usdc} mUSDC`);
  if (before.usdc >= 700 && before.sol >= 0.15) return before;

  const res = await fetch(FAUCET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: owner.toBase58() }),
  });
  const body = await res.json().catch(() => ({}));
  console.log("faucet", res.status, JSON.stringify(body));
  if (res.ok && body.signature) {
    await connection.confirmTransaction(body.signature, "confirmed").catch((error) => {
      console.log("faucet confirm warning:", error.message);
    });
  }

  for (let i = 0; i < 3; i += 1) {
    const now = await balances(connection, owner);
    if (now.sol >= 0.45) break;
    try {
      console.log("requesting 1 SOL airdrop");
      const sig = await connection.requestAirdrop(owner, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
    } catch (error) {
      console.log("airdrop failed:", error.message.split("\n")[0]);
      await sleep(2000);
    }
  }
  const after = await balances(connection, owner);
  console.log(`balances after funding: ${after.sol.toFixed(4)} SOL, ${after.usdc} mUSDC`);
  return after;
}

function durationFor(def) {
  if (def.durationSecs) return def.durationSecs;
  const secs = Math.floor((Date.parse(def.endIso) - Date.now()) / 1000);
  if (secs < 3600) {
    throw new Error(`${def.key} end time is only ${secs}s away`);
  }
  return secs;
}

async function main() {
  const connection = new Connection(RPC, "confirmed");
  const info = await connection.getAccountInfo(PROGRAM_ID);
  if (!info || !info.executable) {
    throw new Error("pm-AMM program is not executable on this RPC");
  }
  console.log("program executable, bytes", info.data.length);

  const keypair = loadWallet();
  stashWalletCopy();
  console.log("authority", keypair.publicKey.toBase58());

  const provider = new AnchorProvider(connection, new Wallet(keypair), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);

  const money = await fund(connection, keypair.publicKey);
  if (money.usdc < 40) {
    throw new Error("Not enough mUSDC to seed. Faucet did not fund this wallet.");
  }
  if (money.sol < 0.04) {
    throw new Error("Not enough SOL to create a market. Airdrop and faucet were both short.");
  }

  const doc = readOut() || blankDoc(keypair.publicKey.toBase58());
  doc.authority = keypair.publicKey.toBase58();
  doc.rpc = RPC;
  doc.programId = PROGRAM_ID.toBase58();
  doc.collateralMint = USDC_MINT.toBase58();

  for (const def of MARKETS) {
    if (doc.markets.some((market) => market.key === def.key)) {
      console.log("exists", def.key);
      continue;
    }
    const solNow = (await connection.getBalance(keypair.publicKey)) / LAMPORTS_PER_SOL;
    if (solNow < 0.045) {
      console.log(`stopping before ${def.key}: only ${solNow.toFixed(4)} SOL left`);
      break;
    }
    const durationSecs = durationFor(def);
    console.log(`creating ${def.key} (${durationSecs}s, ${def.depositUsdc} mUSDC, ${def.initialPriceBps} bps)`);
    let created;
    try {
      created = await retry(def.key, () =>
        client.send.createMarket({
          name: def.name,
          durationSecs,
          initialPriceBps: def.initialPriceBps,
          depositUsdc: def.depositUsdc,
        }),
      );
    } catch (error) {
      console.log(`skipping ${def.key} after repeated failures`);
      continue;
    }
    const account = await retry(`fetch ${def.key}`, () => client.fetchMarket(new PublicKey(created.marketPda)));
    if (!account) throw new Error(`market ${created.marketPda} missing after create`);
    const state = curve(account);
    const row = {
      key: def.key,
      pda: created.marketPda,
      marketId: created.marketId,
      name: decodeName(account.name) || def.name,
      category: def.category,
      blurb: def.blurb,
      endTs: bn(account.endTs),
      signature: created.signature,
      lifecycle: Boolean(def.lifecycle),
      openingPrice: state.price,
    };
    doc.markets.push(row);
    doc.seededAt = new Date().toISOString();
    writeOut(doc);
    console.log("created", def.key, row.pda, "price", state.price.toFixed(4), "tx", created.signature);

    if (def.lifecycle && !(doc.settlement && doc.settlement.buySignature)) {
      const buy = quoteBuyYes(account, 5);
      const buySig = await retry("drill buy", () =>
        client.send.swap(new PublicKey(created.marketPda), "usdcToYes", 5_000_000, buy.minOut),
      );
      doc.settlement = { marketPda: created.marketPda, buySignature: buySig, winningSide: "yes" };
      writeOut(doc);
      console.log("drill buy", buySig);
    }
  }

  const drillEarly = doc.markets.find((market) => market.key === "settlement-drill");
  if (drillEarly && !(doc.settlement && doc.settlement.buySignature)) {
    const pda = new PublicKey(drillEarly.pda);
    const account = await client.fetchMarket(pda);
    const now = Math.floor(Date.now() / 1000);
    if (account && !account.resolved && bn(account.endTs) > now + 15) {
      const buy = quoteBuyYes(account, 5);
      const buySig = await retry("drill buy", () => client.send.swap(pda, "usdcToYes", 5_000_000, buy.minOut));
      doc.settlement = { marketPda: drillEarly.pda, buySignature: buySig, winningSide: "yes" };
      writeOut(doc);
      console.log("drill buy", buySig);
    } else {
      console.log("drill already closed before the proving buy");
    }
  }

  const tradeMarket = doc.markets.find((market) => market.key === "sol-140") || doc.markets.find((market) => !market.lifecycle);
  if (tradeMarket && !doc.proof) {
    const pda = new PublicKey(tradeMarket.pda);
    const before = await client.fetchMarket(pda);
    const buy = quoteBuyYes(before, 8);
    console.log("buy quote", JSON.stringify(buy));
    const buySig = await retry("buy", () => client.send.swap(pda, "usdcToYes", 8_000_000, buy.minOut));
    const mid = await client.fetchMarket(pda);
    const afterBuy = curve(mid);
    let sellSig = null;
    let afterSell = null;
    try {
      const sellMicro = Math.floor(buy.output * 0.4);
      const sell = quoteSellYes(mid, sellMicro);
      console.log("sell quote", sellMicro, JSON.stringify(sell));
      sellSig = await retry("sell", () => client.send.swap(pda, "yesToUsdc", sellMicro, sell.minOut));
      afterSell = curve(await client.fetchMarket(pda));
    } catch (error) {
      console.log("sell failed:", error.message.split("\n")[0]);
    }
    doc.proof = {
      marketPda: tradeMarket.pda,
      buySignature: buySig,
      sellSignature: sellSig,
      usdcIn: 8,
      priceBefore: buy.price,
      priceAfterBuy: afterBuy.price,
      priceAfterSell: afterSell ? afterSell.price : null,
    };
    writeOut(doc);
    console.log("proof", JSON.stringify(doc.proof, null, 2));
  }

  const drill = doc.markets.find((market) => market.key === "settlement-drill");
  if (drill && !doc.settlement) {
    const pda = new PublicKey(drill.pda);
    const account = await client.fetchMarket(pda);
    const now = Math.floor(Date.now() / 1000);
    if (bn(account.endTs) <= now) {
      doc.settlement = await settleDrill(client, drill);
      writeOut(doc);
    } else {
      console.log(`settlement drill still open for ${bn(account.endTs) - now}s — run node scripts/settle.cjs`);
    }
  }

  console.log("SEEDED", JSON.stringify({ authority: doc.authority, markets: doc.markets.map((m) => ({ key: m.key, pda: m.pda, marketId: m.marketId })), proof: doc.proof, settlement: doc.settlement }, null, 2));
}

async function settleDrill(client, drill) {
  const pda = new PublicKey(drill.pda);
  const existing = readOut();
  const settlement = {
    marketPda: drill.pda,
    winningSide: "yes",
    buySignature: existing.settlement ? existing.settlement.buySignature : null,
  };
  const account = await client.fetchMarket(pda);
  if (!account.resolved) {
    settlement.resolveSignature = await retry("resolve", () => client.send.resolveMarket(pda, "yes"));
  } else {
    settlement.resolveSignature = existing.settlement ? existing.settlement.resolveSignature : null;
  }
  settlement.claimSignature = await retry("claim", () => client.send.claimWinnings(pda));
  console.log("settled", JSON.stringify(settlement));
  return settlement;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
