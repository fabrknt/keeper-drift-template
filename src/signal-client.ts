/**
 * Signal Client — fetches intelligence from Yogi Signal API.
 *
 * This replaces the entire signal detection / regime engine layer.
 * One HTTP call gets you: regime state, deployment %, leverage, mode.
 */

export interface Regime {
  volRegime: string;
  signalSeverity: number;
  deploymentPct: number;
  maxLeverage: number;
  rebalanceMode: string;
  reason: string;
  stale: boolean;
}

const FALLBACK_REGIME: Regime = {
  volRegime: "normal",
  signalSeverity: 1,
  deploymentPct: 50,
  maxLeverage: 1.0,
  rebalanceMode: "cautious",
  reason: "API fallback",
  stale: true,
};

let cachedRegime: Regime | null = null;
let cacheTime = 0;
const CACHE_TTL_MS = 300_000; // 5 minutes

export async function fetchRegime(apiUrl: string, apiKey: string): Promise<Regime> {
  // Return cache if fresh
  if (cachedRegime && Date.now() - cacheTime < CACHE_TTL_MS) {
    return cachedRegime;
  }

  try {
    const res = await fetch(`${apiUrl}/v1/regime`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      console.error(`[signal-client] API returned ${res.status}`);
      return cachedRegime ?? FALLBACK_REGIME;
    }

    const { data, meta } = await res.json();

    if (!data) {
      return cachedRegime ?? FALLBACK_REGIME;
    }

    const regime: Regime = {
      volRegime: data.volRegime ?? "normal",
      signalSeverity: data.signalSeverity ?? 0,
      deploymentPct: data.deploymentPct ?? 50,
      maxLeverage: data.maxLeverage ?? 1.0,
      rebalanceMode: data.rebalanceMode ?? "cautious",
      reason: data.reason ?? "",
      stale: meta?.stale ?? false,
    };

    cachedRegime = regime;
    cacheTime = Date.now();
    return regime;
  } catch (err) {
    console.error(`[signal-client] API error: ${err}`);
    return cachedRegime ?? FALLBACK_REGIME;
  }
}

export async function fetchSignals(apiUrl: string, apiKey: string): Promise<unknown | null> {
  try {
    const res = await fetch(`${apiUrl}/v1/signals`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const { data } = await res.json();
    return data;
  } catch {
    return null;
  }
}

export async function fetchFunding(apiUrl: string, apiKey: string): Promise<unknown[] | null> {
  try {
    const res = await fetch(`${apiUrl}/v1/funding`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const { data } = await res.json();
    return data;
  } catch {
    return null;
  }
}
