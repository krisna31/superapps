import React from 'react';
import { TrendingDown, TrendingUp, Layers, Wallet, Scale } from 'lucide-react';
import { AvgMarketType, UsdAssetClass } from '@/types';
import {
  AvgPositionSummary,
  formatIdr,
  formatPercent,
  formatUnits,
  formatUsd,
} from '@/utils/avgCalculator';

interface AvgSummaryCardsProps {
  market: AvgMarketType;
  assetClass?: UsdAssetClass;
  ticker: string;
  summary: AvgPositionSummary;
  includeFees: boolean;
  showIdrPreview: boolean;
  usdIdrRate: number;
}

export const AvgSummaryCards: React.FC<AvgSummaryCardsProps> = ({
  market,
  assetClass,
  ticker,
  summary,
  includeFees,
  showIdrPreview,
  usdIdrRate,
}) => {
  const formatPrice = (val: number, ihsgDecimals = 2): string =>
    market === 'ihsg' ? formatIdr(val, ihsgDecimals) : formatUsd(val);

  const hasValidPosition = summary.totalUnits > 0;
  const pnlPositive = (summary.pnl?.unrealizedPnl ?? 0) >= 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* 1. Average Price */}
      <div className="ios-inset-grouped p-4 bg-surface shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary font-medium">Average Price</span>
            <div className="w-7 h-7 rounded-sm bg-accent-primary/10 text-accent-primary flex items-center justify-center">
              <Scale className="w-3.5 h-3.5" />
            </div>
          </div>
          <div
            data-testid="summary-avg-price"
            className="mt-2 text-xl sm:text-2xl font-display font-bold text-ink tabular-nums tracking-tight break-all"
          >
            {hasValidPosition ? formatPrice(summary.effectiveAvgPrice, 2) : '—'}
          </div>
        </div>

        <div className="mt-2 space-y-1 text-[11px] text-ink-muted">
          {hasValidPosition && includeFees && summary.totalBuyFees > 0 && (
            <div className="tabular-nums">Gross avg: {formatPrice(summary.grossAvgPrice, 2)}</div>
          )}
          {hasValidPosition && market === 'usd' && showIdrPreview && usdIdrRate > 0 && (
            <div className="tabular-nums">≈ {formatIdr(summary.effectiveAvgPrice * usdIdrRate)}</div>
          )}
          {summary.avgPriceChangePct !== null && summary.initialAvgPrice !== null && (
            <div
              data-testid="summary-avg-shift"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium tabular-nums ${
                summary.avgPriceChangePct < 0
                  ? 'bg-status-success/10 text-status-success'
                  : summary.avgPriceChangePct > 0
                  ? 'bg-status-warning/10 text-status-warning'
                  : 'bg-subtle text-ink-secondary'
              }`}
            >
              <span>{formatPrice(summary.initialAvgPrice, 2)}</span>
              <span>→</span>
              <span>{formatPercent(summary.avgPriceChangePct)}</span>
            </div>
          )}
          {!hasValidPosition && <span>Enter price &amp; quantity above</span>}
        </div>
      </div>

      {/* 2. Total Position */}
      <div className="ios-inset-grouped p-4 bg-surface shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary font-medium">Total Position</span>
            <div className="w-7 h-7 rounded-sm bg-subtle text-ink-secondary flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div
            data-testid="summary-total-position"
            className="mt-2 text-xl sm:text-2xl font-display font-bold text-ink tabular-nums tracking-tight break-words"
          >
            {market === 'ihsg'
              ? `${summary.totalLots.toLocaleString('id-ID')} lot`
              : `${formatUnits(summary.totalUnits, 'usd', assetClass)} ${ticker || 'units'}`}
          </div>
        </div>

        <div className="mt-2 space-y-1 text-[11px] text-ink-muted tabular-nums">
          {market === 'ihsg' ? (
            <div>
              {formatUnits(summary.totalUnits, 'ihsg')} shares · {summary.validEntryCount}{' '}
              {summary.validEntryCount === 1 ? 'entry' : 'entries'}
            </div>
          ) : (
            <div>
              {summary.validEntryCount}{' '}
              {summary.validEntryCount === 1 ? 'buy tranche' : 'buy tranches'}
            </div>
          )}
        </div>
      </div>

      {/* 3. Total Capital */}
      <div className="ios-inset-grouped p-4 bg-surface shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary font-medium">Total Capital</span>
            <div className="w-7 h-7 rounded-sm bg-accent-primary/10 text-accent-primary flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div
            data-testid="summary-total-capital"
            className="mt-2 text-xl sm:text-2xl font-display font-bold text-ink tabular-nums tracking-tight break-all"
          >
            {formatPrice(summary.totalNetCost, 0)}
          </div>
        </div>

        <div className="mt-2 space-y-1 text-[11px] text-ink-muted tabular-nums">
          {includeFees && summary.totalBuyFees > 0 && (
            <div>Incl. {formatPrice(summary.totalBuyFees, 0)} buy fee</div>
          )}
          {market === 'ihsg' && summary.totalUnspentBudget > 0 && (
            <div className="text-status-info font-medium">
              Unspent cash: {formatIdr(summary.totalUnspentBudget)}
            </div>
          )}
          {hasValidPosition && market === 'usd' && showIdrPreview && usdIdrRate > 0 && (
            <div>≈ {formatIdr(summary.totalNetCost * usdIdrRate)}</div>
          )}
          {!hasValidPosition && <span>Cost basis across entries</span>}
        </div>
      </div>

      {/* 4. Unrealized P/L & Break-Even */}
      <div className="ios-inset-grouped p-4 bg-surface shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary font-medium">
              {summary.pnl ? 'Unrealized P/L' : 'Break-Even Price'}
            </span>
            <div
              className={`w-7 h-7 rounded-sm flex items-center justify-center ${
                summary.pnl
                  ? pnlPositive
                    ? 'bg-status-success/10 text-status-success'
                    : 'bg-status-danger/10 text-status-danger'
                  : 'bg-subtle text-ink-secondary'
              }`}
            >
              {summary.pnl && !pnlPositive ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5" />
              )}
            </div>
          </div>

          {summary.pnl ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
              <span
                data-testid="summary-unrealized-pnl"
                className={`text-xl sm:text-2xl font-display font-bold tabular-nums tracking-tight break-all ${
                  pnlPositive ? 'text-status-success' : 'text-status-danger'
                }`}
              >
                {summary.pnl.unrealizedPnl > 0 ? '+' : ''}
                {formatPrice(summary.pnl.unrealizedPnl, 0)}
              </span>
              <span
                className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                  pnlPositive
                    ? 'bg-status-success/10 text-status-success'
                    : 'bg-status-danger/10 text-status-danger'
                }`}
              >
                {formatPercent(summary.pnl.unrealizedPnlPct)}
              </span>
            </div>
          ) : (
            <div
              data-testid="summary-break-even"
              className="mt-2 text-xl sm:text-2xl font-display font-bold text-ink tabular-nums tracking-tight break-all"
            >
              {hasValidPosition ? formatPrice(summary.breakEvenPrice, 2) : '—'}
            </div>
          )}
        </div>

        <div className="mt-2 space-y-1 text-[11px] text-ink-muted tabular-nums">
          {summary.pnl ? (
            <>
              <div>
                Net value: {formatPrice(summary.pnl.netMarketValue, 0)}
                {market === 'usd' && showIdrPreview && usdIdrRate > 0 && (
                  <span className="ml-1">({formatIdr(summary.pnl.netMarketValue * usdIdrRate)})</span>
                )}
              </div>
              <div>
                Break-even: {formatPrice(summary.breakEvenPrice, 2)}
                {summary.pnl.gainToBreakEvenPct > 0 && (
                  <span className="ml-1 text-status-warning font-medium">
                    (Need +{summary.pnl.gainToBreakEvenPct.toFixed(2)}%)
                  </span>
                )}
              </div>
            </>
          ) : (
            <span>
              {hasValidPosition
                ? 'Fee-adjusted exit · enter market price for P/L'
                : 'Target exit price after fees'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
