const COINGECKO_SYMBOL_MAP: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  AVAX: 'avalanche-2',
  LINK: 'chainlink',
  SUI: 'sui',
  TON: 'the-open-network',
  LTC: 'litecoin',
  DOT: 'polkadot',
  MATIC: 'matic-network',
  POL: 'polygon-ecosystem-token',
  ARB: 'arbitrum',
  OP: 'optimism',
  USDT: 'tether',
  USDC: 'usd-coin',
};

async function fetchJsonWithTimeout(url: string, timeoutMs = 5000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeCryptoSymbol(symbol: string): string | null {
  if (!symbol || typeof symbol !== 'string') return null;
  let clean = symbol.trim().toUpperCase();
  clean = clean.replace(/(\/USDT|-USDT|\/USD|-USD)$/i, '');
  if (clean.length > 4 && clean.endsWith('USDT')) {
    clean = clean.slice(0, -4);
  }
  if (!/^[A-Z0-9]{1,12}$/.test(clean)) {
    return null;
  }
  return clean;
}

export async function fetchUsdIdrRate(): Promise<{
  rate: number;
  source: string;
  fetchedAt: number;
}> {
  try {
    const data = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD', 5000);
    const rate = Number(data?.rates?.IDR);
    if (Number.isFinite(rate) && rate > 1000 && rate < 100000) {
      return { rate, source: 'open.er-api.com', fetchedAt: Date.now() };
    }
  } catch {
    // Fall back to Frankfurter
  }

  try {
    const data = await fetchJsonWithTimeout('https://api.frankfurter.app/latest?from=USD&to=IDR', 5000);
    const rate = Number(data?.rates?.IDR);
    if (Number.isFinite(rate) && rate > 1000 && rate < 100000) {
      return { rate, source: 'frankfurter.app', fetchedAt: Date.now() };
    }
  } catch {
    // Both failed
  }

  throw new Error('Could not fetch live USD/IDR rate. Enter the exchange rate manually.');
}

export async function fetchCryptoUsdPrice(symbol: string): Promise<{
  price: number;
  symbol: string;
  source: string;
  fetchedAt: number;
}> {
  const clean = normalizeCryptoSymbol(symbol);
  if (!clean) {
    throw new Error('Enter a valid crypto ticker symbol (e.g., BTC, ETH, SOL).');
  }

  if (clean !== 'USDT' && clean !== 'USDC') {
    try {
      const data = await fetchJsonWithTimeout(
        `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(clean)}USDT`,
        5000
      );
      const price = Number(data?.price);
      if (Number.isFinite(price) && price > 0) {
        return { price, symbol: clean, source: 'Binance', fetchedAt: Date.now() };
      }
    } catch {
      // Fall back to CoinGecko
    }
  }

  const cgId = COINGECKO_SYMBOL_MAP[clean];
  if (cgId) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(cgId)}&vs_currencies=usd`,
        5000
      );
      const price = Number(data?.[cgId]?.usd);
      if (Number.isFinite(price) && price > 0) {
        return { price, symbol: clean, source: 'CoinGecko', fetchedAt: Date.now() };
      }
    } catch {
      // Fall through to unified error
    }
  }

  throw new Error(`Could not fetch live price for ${clean}. Enter the market price manually.`);
}
