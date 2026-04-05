# Fabrknt Keeper Template — Drift (Solana)

A delta-neutral funding rate keeper powered by the **Yogi Signal API**. Intelligence comes from the API. Execution runs locally with **your** wallet.

## How It Works

```
┌─────────────────────────┐     ┌──────────────────────┐
│  Yogi Signal API        │     │  Your Machine        │
│  (paid, $99/mo Pro)     │     │                      │
│                         │     │  This keeper          │
│  regime: "defensive"    │────>│  (open source)        │
│  deployment: 30%        │     │         │             │
│  leverage: 0.5x         │     │         ▼             │
│  signals: [oi_shift]    │     │  Your Solana wallet   │
│                         │     │  (your keys, your $)  │
└─────────────────────────┘     └──────────────────────┘
```

**You provide:** API key + Solana keypair.
**Fabrknt provides:** Real-time regime decisions powered by 5D signal detection and cross-venue intelligence.
**Fabrknt never touches your funds.**

## Quick Start

```bash
# Clone
git clone https://github.com/fabrknt/keeper-drift-template.git
cd keeper-drift-template

# Install
npm install

# Configure
cp .env.example .env
# Edit .env:
#   FABRKNT_API_KEY=fbrk_your_key  (get at https://flow.fabrknt.com/dashboard)
#   KEYPAIR_PATH=./keypair.json    (YOUR Solana wallet)
#   RPC_URL=https://your-rpc-url

# Run
npm start
```

## What the Signal API Provides

| Endpoint | What It Returns |
|----------|----------------|
| `/v1/regime` | Deployment %, leverage cap, rebalance mode (the main decision) |
| `/v1/signals` | 5D anomaly detection (OI shift, liquidation cascade, funding vol, spread, cross-venue) |
| `/v1/cross-venue` | Drift vs Binance/Bybit funding comparison |
| `/v1/funding` | Market rankings by funding rate |
| `/v1/imbalances` | Market imbalance scores |

## What Runs Locally

- Position execution via Drift SDK
- Health monitoring (collateral, drawdown)
- Emergency exits
- Order management

## API Fallback

If the signal API is unreachable:
- Keeper enters **fallback mode** (50% deployment, cautious)
- No new positions opened
- Existing positions maintained with local health monitoring

## Pricing

This keeper template is **free and open source**. The signal API requires a Pro subscription ($99/mo) at [flow.fabrknt.com/dashboard](https://flow.fabrknt.com/dashboard).

## License

MIT
