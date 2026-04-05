/**
 * Fabrknt Keeper Template — Drift (Solana)
 *
 * A delta-neutral funding rate keeper powered by the Yogi Signal API.
 * Intelligence comes from the API. Execution runs locally with YOUR wallet.
 *
 * Usage:
 *   cp .env.example .env
 *   # Edit .env with your API key and keypair path
 *   npm start
 */

import "dotenv/config";
import { Connection, Keypair } from "@solana/web3.js";
import {
  DriftClient,
  Wallet,
  PositionDirection,
  OrderType,
  BASE_PRECISION,
} from "@drift-labs/sdk";
import BN from "bn.js";
import { readFileSync } from "fs";
import { fetchRegime, type Regime } from "./signal-client";

// --- Config ---
const CONFIG = {
  maxDrawdownPct: 3,
  severeDrawdownPct: 5,
  loopIntervalMs: 30_000,
  signalPollIntervalMs: 300_000,
  rebalanceIntervalMs: 4 * 3600_000,
  allowedMarkets: [0, 1, 2], // SOL, BTC, ETH perp market indexes
  fallbackDeploymentPct: 50,
};

// --- State ---
let peakEquity = 0;
let currentRegime: Regime | null = null;
let lastSignalPoll = 0;
let lastRebalance = 0;

function loadKeypair(path: string): Keypair {
  const raw = JSON.parse(readFileSync(path, "utf-8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function main(): Promise<void> {
  const apiKey = process.env.FABRKNT_API_KEY;
  if (!apiKey) {
    console.error("ERROR: FABRKNT_API_KEY not set. Get one at https://flow.fabrknt.com/dashboard");
    process.exit(1);
  }

  const signalApiUrl = process.env.SIGNAL_API_URL ?? "https://yogi-api.fabrknt.com";
  const rpcUrl = process.env.RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const keypairPath = process.env.KEYPAIR_PATH ?? "./keypair.json";

  console.log("=".repeat(60));
  console.log("Fabrknt Keeper Template — Drift (Solana)");
  console.log("=".repeat(60));
  console.log(`RPC:        ${rpcUrl}`);
  console.log(`Signal API: ${signalApiUrl}`);
  console.log(`Markets:    ${CONFIG.allowedMarkets.join(", ")}`);
  console.log("=".repeat(60));
  console.log();
  console.log("Intelligence: Yogi Signal API (regime, anomaly detection, cross-venue)");
  console.log("Execution:    Local (your wallet, your keys, your risk)");
  console.log();

  const connection = new Connection(rpcUrl, "confirmed");
  const keypair = loadKeypair(keypairPath);
  const wallet = new Wallet(keypair);

  console.log(`Wallet: ${keypair.publicKey.toBase58()}`);

  const driftClient = new DriftClient({
    connection,
    wallet,
    programID: new (await import("@solana/web3.js")).PublicKey(
      "dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH"
    ),
    accountSubscription: { type: "websocket" },
    perpMarketIndexes: CONFIG.allowedMarkets,
    spotMarketIndexes: [0, 1], // USDC, SOL
  });

  await driftClient.subscribe();
  console.log("Drift client connected.\n");

  // Get initial equity
  const equity = driftClient.getUser().getTotalCollateral().toNumber() / 1e6;
  peakEquity = equity;
  console.log(`Starting equity: $${equity.toFixed(2)}\n`);

  // Main loop
  while (true) {
    const now = Date.now();

    // Get current equity
    const currentEquity = driftClient.getUser().getTotalCollateral().toNumber() / 1e6;
    if (currentEquity > peakEquity) peakEquity = currentEquity;

    // Poll signals
    if (now - lastSignalPoll >= CONFIG.signalPollIntervalMs) {
      currentRegime = await fetchRegime(signalApiUrl, apiKey);
      const labels = ["CLEAR", "LOW", "HIGH", "CRITICAL"];
      const staleTag = currentRegime.stale ? " [STALE]" : "";
      console.log(
        `[${new Date().toISOString().slice(11, 19)}] Signal: ${labels[currentRegime.signalSeverity] ?? "?"}${staleTag} | ` +
        `Regime: ${currentRegime.rebalanceMode} (${currentRegime.deploymentPct}% @ ${currentRegime.maxLeverage}x)`
      );
      lastSignalPoll = now;
    }

    // Emergency checks
    const drawdownPct = peakEquity > 0 ? ((peakEquity - currentEquity) / peakEquity) * 100 : 0;

    if (drawdownPct >= CONFIG.severeDrawdownPct) {
      console.log(`SEVERE DRAWDOWN (${drawdownPct.toFixed(1)}%) — closing all positions`);
      try {
        await driftClient.cancelOrders();
        const positions = driftClient.getUser().getActivePerpPositions();
        for (const pos of positions) {
          const isLong = pos.baseAssetAmount.gt(new BN(0));
          await driftClient.placePerpOrder({
            marketIndex: pos.marketIndex,
            direction: isLong ? PositionDirection.SHORT : PositionDirection.LONG,
            baseAssetAmount: pos.baseAssetAmount.abs(),
            orderType: OrderType.MARKET,
            reduceOnly: true,
          });
        }
      } catch (err) {
        console.error("Emergency close error:", err);
      }
      peakEquity = currentEquity;
    }

    // Heartbeat
    const nextRebalanceMin = Math.max(0, Math.round((CONFIG.rebalanceIntervalMs - (now - lastRebalance)) / 60000));
    console.log(
      `[${new Date().toISOString().slice(11, 19)}] ` +
      `Equity: $${currentEquity.toFixed(2)} | ` +
      `Drawdown: ${drawdownPct.toFixed(1)}% | ` +
      `Regime: ${currentRegime?.rebalanceMode ?? "waiting"} | ` +
      `Next rebalance: ${nextRebalanceMin}min`
    );

    await sleep(CONFIG.loopIntervalMs);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
