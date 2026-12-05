/**
 * Resolve and claim the five-minute settlement drill once its clock has passed.
 * Uses the gitignored seeding wallet. Safe to re-run.
 */
const fs = require("fs");
const path = require("path");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { PmAmmClient } = require("@pm-amm/sdk");
const { estimateSwapOutput, i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");

const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const WALLET_PATH = path.join(__dirname, ".seed-wallet.json");
const OUT_PATH = path.join(__dirname, "..", "src", "data", "seeded.json");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function main() {
  if (!fs.existsSync(WALLET_PATH) || !fs.existsSync(OUT_PATH)) {
    throw new Error("Run npm run seed first.");
  }
  const doc = JSON.parse(fs.readFileSync(OUT_PATH, "utf8"));
  const drill = doc.markets.find((market) => market.key === "settlement-drill");
  if (!drill) throw new Error("No settlement drill in seeded.json");
  if (doc.settlement && doc.settlement.claimSignature) {
    console.log("already settled", doc.settlement.claimSignature);
    return;
  }

  const secret = Uint8Array.from(JSON.parse(fs.readFileSync(WALLET_PATH, "utf8")));
  const keypair = Keypair.fromSecretKey(secret);
  const connection = new Connection(RPC, "confirmed");
  const provider = new AnchorProvider(connection, new Wallet(keypair), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const pda = new PublicKey(drill.pda);

  let account = await client.fetchMarket(pda);
  const waitMs = Math.max(0, bn(account.endTs) * 1000 - Date.now() + 5000);
  if (waitMs > 0) {
    console.log(`waiting ${Math.ceil(waitMs / 1000)}s for the drill clock`);
    await sleep(waitMs);
    account = await client.fetchMarket(pda);
  }

  doc.settlement = doc.settlement || { marketPda: drill.pda };
  if (!doc.settlement.buySignature) {
    const state = curve(account);
    const micro = 5_000_000;
    const netIn = Math.floor((micro * 9800) / 10_000);
    const est = estimateSwapOutput(state.reserveYes, state.reserveNo, state.lEff, netIn, "yes");
    const minOut = Math.floor(Math.max(0, est.output) * 0.97);
    doc.settlement.buySignature = await client.send.swap(pda, "usdcToYes", micro, minOut);
    fs.writeFileSync(OUT_PATH, JSON.stringify(doc, null, 2) + "\n");
    console.log("bought YES", doc.settlement.buySignature);
    account = await client.fetchMarket(pda);
  }

  if (!account.resolved) {
    doc.settlement.resolveSignature = await client.send.resolveMarket(pda, "yes");
    fs.writeFileSync(OUT_PATH, JSON.stringify(doc, null, 2) + "\n");
    console.log("resolved YES", doc.settlement.resolveSignature);
  }

  if (!doc.settlement.claimSignature) {
    doc.settlement.claimSignature = await client.send.claimWinnings(pda);
    doc.settlement.winningSide = "yes";
    fs.writeFileSync(OUT_PATH, JSON.stringify(doc, null, 2) + "\n");
    console.log("claimed", doc.settlement.claimSignature);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
