import { AvgBuyEntry, AvgMarketType, UsdAssetClass } from '@/types';

export const IHSG_SHARES_PER_LOT = 100;
export const DEFAULT_IHSG_BUY_FEE_PCT = 0.15;
export const DEFAULT_IHSG_SELL_FEE_PCT = 0.25;
export const DEFAULT_USD_BUY_FEE_PCT = 0;
export const DEFAULT_USD_SELL_FEE_PCT = 0;
export const DEFAULT_USD_IDR_RATE = 16000;

export const IHSG_PRESET_TICKERS = [
  'BBCA',
  'BBRI',
  'BMRI',
  'TLKM',
  'ASII',
  'BBNI',
  'GOTO',
  'AMMN',
] as const;

export const USD_PRESET_TICKERS: ReadonlyArray<{
  ticker: string;
  assetClass: UsdAssetClass;
  label: string;
}> = [
  { ticker: 'BTC', assetClass: 'crypto', label: 'Bitcoin' },
  { ticker: 'ETH', assetClass: 'crypto', label: 'Ethereum' },
  { ticker: 'SOL', assetClass: 'crypto', label: 'Solana' },
  { ticker: 'SPY', assetClass: 'us_stock', label: 'SPDR S&P 500' },
  { ticker: 'QQQ', assetClass: 'us_stock', label: 'Invesco QQQ' },
  { ticker: 'VOO', assetClass: 'us_stock', label: 'Vanguard S&P 500' },
  { ticker: 'NVDA', assetClass: 'us_stock', label: 'NVIDIA' },
];

export interface ResolvedAvgEntry {
  id: string;
  lots: number;
  units: number;
  grossCost: number;
  buyFee: number;
  netCost: number;
  effectiveUnitPrice: number;
  unspentBudget: number;
  isValid: boolean;
}

export interface AvgPnlSummary {
  grossMarketValue: number;
  estimatedSellFee: number;
  netMarketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  gainToBreakEvenPct: number;
}

export interface AvgPositionSummary {
  resolvedEntries: ResolvedAvgEntry[];
  validEntryCount: number;
  totalLots: number;
  totalUnits: number;
  totalGrossCost: number;
  totalBuyFees: number;
  totalNetCost: number;
  totalUnspentBudget: number;
  grossAvgPrice: number;
  effectiveAvgPrice: number;
  breakEvenPrice: number;
  initialAvgPrice: number | null;
  avgPriceChange: number | null;
  avgPriceChangePct: number | null;
  pnl: AvgPnlSummary | null;
}

export type TargetAvgResult =
  | { status: 'incomplete' }
  | { status: 'invalid'; reason: string }
  | {
      status: 'ok';
      direction: 'down' | 'up';
      requiredLots: number;
      requiredUnits: number;
      requiredGrossCost: number;
      requiredBuyFee: number;
      requiredNetCost: number;
      projectedTotalLots: number;
      projectedTotalUnits: number;
      projectedAvgPrice: number;
    };

function clampFeeRate(includeFees: boolean, feePct: number): number {
  if (!includeFees || !Number.isFinite(feePct) || feePct <= 0) return 0;
  return Math.min(0.25, Math.max(0, feePct) / 100);
}

export function resolveAvgEntry(
  entry: AvgBuyEntry,
  market: AvgMarketType,
  includeFees: boolean,
  buyFeePct: number
): ResolvedAvgEntry {
  const empty: ResolvedAvgEntry = {
    id: entry.id,
    lots: 0,
    units: 0,
    grossCost: 0,
    buyFee: 0,
    netCost: 0,
    effectiveUnitPrice: 0,
    unspentBudget: 0,
    isValid: false,
  };

  if (!Number.isFinite(entry.price) || entry.price <= 0) {
    return empty;
  }

  const buyFeeRate = clampFeeRate(includeFees, buyFeePct);

  if (market === 'ihsg') {
    if (entry.inputMode === 'budget') {
      const budget =
        typeof entry.budget === 'number' && Number.isFinite(entry.budget) && entry.budget > 0
          ? entry.budget
          : 0;
      if (budget <= 0) return empty;

      const costPerLot = entry.price * IHSG_SHARES_PER_LOT * (1 + buyFeeRate);
      const lots = costPerLot > 0 ? Math.floor((budget + 1e-9) / costPerLot) : 0;
      const units = lots * IHSG_SHARES_PER_LOT;
      const grossCost = units * entry.price;
      const buyFee = grossCost * buyFeeRate;
      const netCost = grossCost + buyFee;
      const rawRemainder = budget - netCost;
      const unspentBudget = rawRemainder > 1e-6 ? rawRemainder : 0;

      return {
        id: entry.id,
        lots,
        units,
        grossCost,
        buyFee,
        netCost,
        effectiveUnitPrice: units > 0 ? netCost / units : 0,
        unspentBudget,
        isValid: units > 0,
      };
    }

    const lots =
      Number.isFinite(entry.quantity) && entry.quantity > 0 ? Math.floor(entry.quantity) : 0;
    if (lots <= 0) return empty;

    const units = lots * IHSG_SHARES_PER_LOT;
    const grossCost = units * entry.price;
    const buyFee = grossCost * buyFeeRate;
    const netCost = grossCost + buyFee;

    return {
      id: entry.id,
      lots,
      units,
      grossCost,
      buyFee,
      netCost,
      effectiveUnitPrice: netCost / units,
      unspentBudget: 0,
      isValid: true,
    };
  }

  // USD market (fractional units allowed)
  if (entry.inputMode === 'budget') {
    const budget =
      typeof entry.budget === 'number' && Number.isFinite(entry.budget) && entry.budget > 0
        ? entry.budget
        : 0;
    if (budget <= 0) return empty;

    const grossCost = budget / (1 + buyFeeRate);
    const buyFee = budget - grossCost;
    const netCost = budget;
    const units = grossCost / entry.price;

    return {
      id: entry.id,
      lots: 0,
      units,
      grossCost,
      buyFee,
      netCost,
      effectiveUnitPrice: units > 0 ? netCost / units : 0,
      unspentBudget: 0,
      isValid: units > 0,
    };
  }

  const units = Number.isFinite(entry.quantity) && entry.quantity > 0 ? entry.quantity : 0;
  if (units <= 0) return empty;

  const grossCost = units * entry.price;
  const buyFee = grossCost * buyFeeRate;
  const netCost = grossCost + buyFee;

  return {
    id: entry.id,
    lots: 0,
    units,
    grossCost,
    buyFee,
    netCost,
    effectiveUnitPrice: netCost / units,
    unspentBudget: 0,
    isValid: true,
  };
}

export function calculateAvgPositionSummary(params: {
  entries: AvgBuyEntry[];
  market: AvgMarketType;
  includeFees: boolean;
  buyFeePct: number;
  sellFeePct: number;
  currentPrice?: number;
}): AvgPositionSummary {
  const { entries, market, includeFees, buyFeePct, sellFeePct, currentPrice } = params;

  const resolvedEntries = entries.map((entry) =>
    resolveAvgEntry(entry, market, includeFees, buyFeePct)
  );
  const validEntries = resolvedEntries.filter((e) => e.isValid);

  let totalLots = 0;
  let totalUnits = 0;
  let totalGrossCost = 0;
  let totalBuyFees = 0;
  let totalNetCost = 0;
  let totalUnspentBudget = 0;

  for (const r of resolvedEntries) {
    totalLots += r.lots;
    totalUnits += r.units;
    totalGrossCost += r.grossCost;
    totalBuyFees += r.buyFee;
    totalNetCost += r.netCost;
    totalUnspentBudget += r.unspentBudget;
  }

  const grossAvgPrice = totalUnits > 0 ? totalGrossCost / totalUnits : 0;
  const effectiveAvgPrice = totalUnits > 0 ? totalNetCost / totalUnits : 0;

  const sellFeeRate = clampFeeRate(includeFees, sellFeePct);
  const breakEvenPrice = totalUnits > 0 ? effectiveAvgPrice / (1 - sellFeeRate) : 0;

  let initialAvgPrice: number | null = null;
  let avgPriceChange: number | null = null;
  let avgPriceChangePct: number | null = null;

  if (validEntries.length >= 2) {
    initialAvgPrice = validEntries[0].effectiveUnitPrice;
    avgPriceChange = effectiveAvgPrice - initialAvgPrice;
    avgPriceChangePct =
      initialAvgPrice > 0 ? (avgPriceChange / initialAvgPrice) * 100 : 0;
  }

  let pnl: AvgPnlSummary | null = null;
  if (
    typeof currentPrice === 'number' &&
    Number.isFinite(currentPrice) &&
    currentPrice > 0 &&
    totalUnits > 0
  ) {
    const grossMarketValue = totalUnits * currentPrice;
    const estimatedSellFee = grossMarketValue * sellFeeRate;
    const netMarketValue = grossMarketValue - estimatedSellFee;
    const unrealizedPnl = netMarketValue - totalNetCost;
    const unrealizedPnlPct = totalNetCost > 0 ? (unrealizedPnl / totalNetCost) * 100 : 0;
    const gainToBreakEvenPct =
      currentPrice < breakEvenPrice
        ? ((breakEvenPrice - currentPrice) / currentPrice) * 100
        : 0;

    pnl = {
      grossMarketValue,
      estimatedSellFee,
      netMarketValue,
      unrealizedPnl,
      unrealizedPnlPct,
      gainToBreakEvenPct,
    };
  }

  return {
    resolvedEntries,
    validEntryCount: validEntries.length,
    totalLots,
    totalUnits,
    totalGrossCost,
    totalBuyFees,
    totalNetCost,
    totalUnspentBudget,
    grossAvgPrice,
    effectiveAvgPrice,
    breakEvenPrice,
    initialAvgPrice,
    avgPriceChange,
    avgPriceChangePct,
    pnl,
  };
}

export function calculateTargetAverage(params: {
  currentUnits: number;
  currentNetCost: number;
  marketPrice: number;
  targetAvg: number;
  market: AvgMarketType;
  includeFees: boolean;
  buyFeePct: number;
}): TargetAvgResult {
  const {
    currentUnits,
    currentNetCost,
    marketPrice,
    targetAvg,
    market,
    includeFees,
    buyFeePct,
  } = params;

  if (
    !Number.isFinite(currentUnits) ||
    currentUnits <= 0 ||
    !Number.isFinite(currentNetCost) ||
    currentNetCost <= 0 ||
    !Number.isFinite(marketPrice) ||
    marketPrice <= 0 ||
    !Number.isFinite(targetAvg) ||
    targetAvg <= 0
  ) {
    return { status: 'incomplete' };
  }

  const buyFeeRate = clampFeeRate(includeFees, buyFeePct);
  const currentAvg = currentNetCost / currentUnits;
  const effectiveBuyPrice = marketPrice * (1 + buyFeeRate);

  if (Math.abs(effectiveBuyPrice - currentAvg) < 1e-9) {
    return {
      status: 'invalid',
      reason:
        'Planned buy price (with fee) equals your current average, so additional buys will not change your average.',
    };
  }

  if (Math.abs(targetAvg - currentAvg) < 1e-9) {
    return {
      status: 'invalid',
      reason: 'Target average already matches your current average price.',
    };
  }

  const direction: 'down' | 'up' = targetAvg < currentAvg ? 'down' : 'up';

  if (direction === 'down') {
    if (effectiveBuyPrice >= currentAvg) {
      return {
        status: 'invalid',
        reason:
          'To average down, planned buy price (including fee) must be lower than your current average.',
      };
    }
    if (targetAvg <= effectiveBuyPrice) {
      return {
        status: 'invalid',
        reason:
          'Target average must be strictly above your effective buy price (a finite buy cannot reach or go below the buy price).',
      };
    }
  } else {
    if (effectiveBuyPrice <= currentAvg) {
      return {
        status: 'invalid',
        reason:
          'To average up, planned buy price (including fee) must be higher than your current average.',
      };
    }
    if (targetAvg >= effectiveBuyPrice) {
      return {
        status: 'invalid',
        reason:
          'Target average must be strictly below your effective buy price (a finite buy cannot reach or exceed the buy price).',
      };
    }
  }

  const exactUnits =
    (currentUnits * (currentAvg - targetAvg)) / (targetAvg - effectiveBuyPrice);

  if (!Number.isFinite(exactUnits) || exactUnits <= 0) {
    return {
      status: 'invalid',
      reason: 'Could not solve a positive quantity for this target average.',
    };
  }

  if (market === 'ihsg') {
    const requiredLots = Math.max(1, Math.ceil((exactUnits - 1e-9) / IHSG_SHARES_PER_LOT));
    const requiredUnits = requiredLots * IHSG_SHARES_PER_LOT;
    const requiredGrossCost = requiredUnits * marketPrice;
    const requiredBuyFee = requiredGrossCost * buyFeeRate;
    const requiredNetCost = requiredGrossCost + requiredBuyFee;
    const projectedTotalUnits = currentUnits + requiredUnits;
    const projectedTotalLots = Math.round(projectedTotalUnits / IHSG_SHARES_PER_LOT);
    const projectedAvgPrice = (currentNetCost + requiredNetCost) / projectedTotalUnits;

    return {
      status: 'ok',
      direction,
      requiredLots,
      requiredUnits,
      requiredGrossCost,
      requiredBuyFee,
      requiredNetCost,
      projectedTotalLots,
      projectedTotalUnits,
      projectedAvgPrice,
    };
  }

  const requiredUnits = exactUnits;
  const requiredGrossCost = requiredUnits * marketPrice;
  const requiredBuyFee = requiredGrossCost * buyFeeRate;
  const requiredNetCost = requiredGrossCost + requiredBuyFee;
  const projectedTotalUnits = currentUnits + requiredUnits;
  const projectedAvgPrice = (currentNetCost + requiredNetCost) / projectedTotalUnits;

  return {
    status: 'ok',
    direction,
    requiredLots: 0,
    requiredUnits,
    requiredGrossCost,
    requiredBuyFee,
    requiredNetCost,
    projectedTotalLots: 0,
    projectedTotalUnits,
    projectedAvgPrice,
  };
}

export function formatIdr(value: number, maxDecimals = 0): string {
  if (!Number.isFinite(value)) return 'Rp 0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
  return `${sign}Rp ${formatted}`;
}

export function formatUsd(value: number, smartPrecision = true): string {
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const maxDecimals = smartPrecision && abs > 0 && abs < 1 ? 6 : 2;
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  });
  return `${sign}$${formatted}`;
}

export function formatUnits(
  units: number,
  market: AvgMarketType,
  assetClass?: UsdAssetClass
): string {
  if (!Number.isFinite(units)) return '0';
  if (market === 'ihsg') {
    return Math.round(units).toLocaleString('id-ID');
  }
  const maxDecimals = assetClass === 'us_stock' ? 4 : 8;
  const rounded = Number(units.toFixed(maxDecimals));
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatPercent(pct: number): string {
  if (!Number.isFinite(pct)) return '0.00%';
  const sign = pct > 0 ? '+' : pct < 0 ? '-' : '';
  return `${sign}${Math.abs(pct).toFixed(2)}%`;
}
