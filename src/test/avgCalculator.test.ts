import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  calculateAvgPositionSummary,
  calculateTargetAverage,
  formatIdr,
  formatPercent,
  formatUnits,
  formatUsd,
  resolveAvgEntry,
} from '@/utils/avgCalculator';
import {
  fetchCryptoUsdPrice,
  fetchUsdIdrRate,
  normalizeCryptoSymbol,
} from '@/services/marketPriceService';
import { AvgBuyEntry } from '@/types';

describe('avgCalculator Pure Math Engine', () => {
  it('calculates IHSG lot math (1 lot = 100 shares) with 0.15% buy and 0.25% sell fees', () => {
    const entries: AvgBuyEntry[] = [
      { id: '1', inputMode: 'quantity', price: 10000, quantity: 10 }, // 1000 shares -> gross 10,000,000
      { id: '2', inputMode: 'quantity', price: 8000, quantity: 10 }, // 1000 shares -> gross 8,000,000
    ];

    const summary = calculateAvgPositionSummary({
      entries,
      market: 'ihsg',
      includeFees: true,
      buyFeePct: 0.15,
      sellFeePct: 0.25,
      currentPrice: 9500,
    });

    expect(summary.totalLots).toBe(20);
    expect(summary.totalUnits).toBe(2000);
    expect(summary.totalGrossCost).toBe(18_000_000);
    expect(summary.totalBuyFees).toBeCloseTo(27_000, 5);
    expect(summary.totalNetCost).toBeCloseTo(18_027_000, 5);
    expect(summary.grossAvgPrice).toBeCloseTo(9000, 5);
    expect(summary.effectiveAvgPrice).toBeCloseTo(9013.5, 5);

    // Break-even invariant: netMarketValue(breakEvenPrice) === totalNetCost
    const netAtBreakEven = summary.totalUnits * summary.breakEvenPrice * (1 - 0.0025);
    expect(netAtBreakEven).toBeCloseTo(summary.totalNetCost, 5);

    // Before vs after shift
    expect(summary.initialAvgPrice).toBeCloseTo(10015, 5);
    expect(summary.avgPriceChangePct).toBeCloseTo(((9013.5 - 10015) / 10015) * 100, 5);

    // Unrealized P/L at Rp 9,500
    expect(summary.pnl).not.toBeNull();
    expect(summary.pnl!.grossMarketValue).toBe(19_000_000);
    expect(summary.pnl!.estimatedSellFee).toBeCloseTo(47_500, 5);
    expect(summary.pnl!.netMarketValue).toBeCloseTo(18_952_500, 5);
    expect(summary.pnl!.unrealizedPnl).toBeCloseTo(925_500, 5);
    expect(summary.pnl!.gainToBreakEvenPct).toBe(0);
  });

  it('floors IHSG budget mode strictly to whole lots and tracks unspent cash', () => {
    const entry: AvgBuyEntry = {
      id: 'b1',
      inputMode: 'budget',
      price: 9000,
      quantity: 0,
      budget: 10_000_000,
    };

    // Cost per lot with 0.15% fee = 9000 * 100 * 1.0015 = 901,350
    // floor(10,000,000 / 901,350) = 11 lots (9,914,850 net cost, 85,150 unspent)
    const resolved = resolveAvgEntry(entry, 'ihsg', true, 0.15);
    expect(resolved.isValid).toBe(true);
    expect(resolved.lots).toBe(11);
    expect(resolved.units).toBe(1100);
    expect(resolved.grossCost).toBe(9_900_000);
    expect(resolved.buyFee).toBeCloseTo(14_850, 5);
    expect(resolved.netCost).toBeCloseTo(9_914_850, 5);
    expect(resolved.unspentBudget).toBeCloseTo(85_150, 5);

    // Exact 10 lot gross budget with fees off -> 0 unspent
    const exactGross = resolveAvgEntry(
      { id: 'b2', inputMode: 'budget', price: 5000, quantity: 0, budget: 5_000_000 },
      'ihsg',
      false,
      0
    );
    expect(exactGross.lots).toBe(10);
    expect(exactGross.unspentBudget).toBe(0);
  });

  it('handles USD fractional units (BTC & SPY/QQQ) in quantity and budget modes', () => {
    const entries: AvgBuyEntry[] = [
      { id: 'btc1', inputMode: 'quantity', price: 90000, quantity: 0.12345678 },
      { id: 'btc2', inputMode: 'budget', price: 60000, quantity: 0, budget: 3000 },
    ];

    const grossSummary = calculateAvgPositionSummary({
      entries,
      market: 'usd',
      includeFees: false,
      buyFeePct: 0,
      sellFeePct: 0,
    });

    // Entry 1: 0.12345678 * 90000 = 11111.1102
    // Entry 2: 3000 / 60000 = 0.05 BTC
    expect(grossSummary.totalUnits).toBeCloseTo(0.17345678, 8);
    expect(grossSummary.totalNetCost).toBeCloseTo(14111.1102, 4);
    expect(grossSummary.effectiveAvgPrice).toBeCloseTo(14111.1102 / 0.17345678, 4);

    // Budget mode with 0.1% fee treats budget as cash outflow
    const feeEntry = resolveAvgEntry(
      { id: 'spy1', inputMode: 'budget', price: 500, quantity: 0, budget: 1001 },
      'usd',
      true,
      0.1
    );
    expect(feeEntry.grossCost).toBeCloseTo(1000, 6);
    expect(feeEntry.buyFee).toBeCloseTo(1, 6);
    expect(feeEntry.netCost).toBe(1001);
    expect(feeEntry.units).toBeCloseTo(2, 6);
    expect(feeEntry.effectiveUnitPrice).toBeCloseTo(500.5, 6);
  });

  it('computes underwater gainToBreakEvenPct accurately', () => {
    const summary = calculateAvgPositionSummary({
      entries: [{ id: '1', inputMode: 'quantity', price: 100, quantity: 10 }],
      market: 'usd',
      includeFees: false,
      buyFeePct: 0,
      sellFeePct: 0,
      currentPrice: 80,
    });

    expect(summary.breakEvenPrice).toBe(100);
    expect(summary.pnl?.unrealizedPnl).toBe(-200);
    expect(summary.pnl?.unrealizedPnlPct).toBeCloseTo(-20, 5);
    expect(summary.pnl?.gainToBreakEvenPct).toBeCloseTo(25, 5);
  });

  it('solves Target Average Goal-Seek for averaging down and averaging up (USD & IHSG)', () => {
    // USD average down: holding 1 BTC @ 90,000, buy at 60,000 to reach 75,000 -> needs 1 BTC
    const usdDown = calculateTargetAverage({
      currentUnits: 1,
      currentNetCost: 90000,
      marketPrice: 60000,
      targetAvg: 75000,
      market: 'usd',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(usdDown.status).toBe('ok');
    if (usdDown.status === 'ok') {
      expect(usdDown.direction).toBe('down');
      expect(usdDown.requiredUnits).toBeCloseTo(1, 8);
      expect(usdDown.requiredNetCost).toBeCloseTo(60000, 5);
      expect(usdDown.projectedAvgPrice).toBeCloseTo(75000, 5);
    }

    // USD average up: holding 10 SPY @ 500, buy at 600 to reach 540 -> 10*(500-540)/(540-600) = 6.666666...
    const usdUp = calculateTargetAverage({
      currentUnits: 10,
      currentNetCost: 5000,
      marketPrice: 600,
      targetAvg: 540,
      market: 'usd',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(usdUp.status).toBe('ok');
    if (usdUp.status === 'ok') {
      expect(usdUp.direction).toBe('up');
      expect(usdUp.requiredUnits).toBeCloseTo(20 / 3, 6);
      expect(usdUp.projectedAvgPrice).toBeCloseTo(540, 5);
    }

    // IHSG whole-lot rounding up: holding 10 lot (1000 lbr) @ Rp 10,000, buy @ Rp 8,000, target Rp 8,900
    // Exact shares = 1000 * (10000 - 8900) / (8900 - 8000) = 1222.22 -> 13 lots (1300 shares)
    const ihsgDown = calculateTargetAverage({
      currentUnits: 1000,
      currentNetCost: 10_000_000,
      marketPrice: 8000,
      targetAvg: 8900,
      market: 'ihsg',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(ihsgDown.status).toBe('ok');
    if (ihsgDown.status === 'ok') {
      expect(ihsgDown.requiredLots).toBe(13);
      expect(ihsgDown.requiredUnits).toBe(1300);
      expect(ihsgDown.projectedTotalLots).toBe(23);
      expect(ihsgDown.projectedAvgPrice).toBeLessThanOrEqual(8900);
    }
  });

  it('rejects mathematically impossible Target Average Goal-Seek inputs', () => {
    const belowBuyPrice = calculateTargetAverage({
      currentUnits: 1,
      currentNetCost: 90000,
      marketPrice: 70000,
      targetAvg: 65000,
      market: 'usd',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(belowBuyPrice.status).toBe('invalid');

    const equalsBuyPrice = calculateTargetAverage({
      currentUnits: 1000,
      currentNetCost: 10_000_000,
      marketPrice: 8000,
      targetAvg: 8000,
      market: 'ihsg',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(equalsBuyPrice.status).toBe('invalid');

    const incomplete = calculateTargetAverage({
      currentUnits: 0,
      currentNetCost: 0,
      marketPrice: 8000,
      targetAvg: 8500,
      market: 'ihsg',
      includeFees: false,
      buyFeePct: 0,
    });
    expect(incomplete.status).toBe('incomplete');
  });

  it('formats IDR, USD, units, and percentages consistently', () => {
    expect(formatIdr(9500)).toBe('Rp 9.500');
    expect(formatIdr(-150000)).toBe('-Rp 150.000');
    expect(formatUsd(85420.5)).toBe('$85,420.50');
    expect(formatUsd(-120.5)).toBe('-$120.50');
    expect(formatUsd(0.00045)).toBe('$0.00045');
    expect(formatUnits(0.125, 'usd', 'crypto')).toBe('0.125');
    expect(formatUnits(12.34567, 'usd', 'us_stock')).toBe('12.3457');
    expect(formatUnits(1500, 'ihsg')).toBe('1.500');
    expect(formatPercent(12.345)).toBe('+12.35%');
    expect(formatPercent(-5.2)).toBe('-5.20%');
  });
});

describe('marketPriceService Live FX & Crypto Price Fetcher', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes valid crypto symbols and rejects malformed tickers', () => {
    expect(normalizeCryptoSymbol('btc')).toBe('BTC');
    expect(normalizeCryptoSymbol('ETH/USDT')).toBe('ETH');
    expect(normalizeCryptoSymbol('sol-usd')).toBe('SOL');
    expect(normalizeCryptoSymbol('BTCUSDT')).toBe('BTC');
    expect(normalizeCryptoSymbol('USDT')).toBe('USDT');
    expect(normalizeCryptoSymbol('')).toBeNull();
    expect(normalizeCryptoSymbol('BTC?evil=1')).toBeNull();
  });

  it('fetches USD/IDR rate from primary endpoint and falls back to Frankfurter', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ rates: { IDR: 16250 } }),
    } as Response);

    const primary = await fetchUsdIdrRate();
    expect(primary.rate).toBe(16250);
    expect(primary.source).toBe('open.er-api.com');

    fetchMock
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ rates: { IDR: 16180 } }),
      } as Response);

    const fallback = await fetchUsdIdrRate();
    expect(fallback.rate).toBe(16180);
    expect(fallback.source).toBe('frankfurter.app');
  });

  it('throws friendly error when all USD/IDR endpoints fail', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
    await expect(fetchUsdIdrRate()).rejects.toThrow(/enter the exchange rate manually/i);
  });

  it('fetches crypto USD price from Binance and falls back to CoinGecko', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ symbol: 'BTCUSDT', price: '91250.45' }),
    } as Response);

    const btc = await fetchCryptoUsdPrice('btc');
    expect(btc.symbol).toBe('BTC');
    expect(btc.price).toBeCloseTo(91250.45, 2);
    expect(btc.source).toBe('Binance');

    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 451 } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ethereum: { usd: 3250.75 } }),
      } as Response);

    const eth = await fetchCryptoUsdPrice('ETH/USDT');
    expect(eth.symbol).toBe('ETH');
    expect(eth.price).toBeCloseTo(3250.75, 2);
    expect(eth.source).toBe('CoinGecko');
  });

  it('rejects invalid symbols and surfaces friendly error when offline', async () => {
    await expect(fetchCryptoUsdPrice('$$$')).rejects.toThrow(/valid crypto ticker/i);

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
    await expect(fetchCryptoUsdPrice('SOL')).rejects.toThrow(/enter the market price manually/i);
  });
});
