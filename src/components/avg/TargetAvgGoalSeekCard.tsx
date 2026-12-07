import React, { useState, useMemo } from 'react';
import { Target, Plus, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { AvgMarketType, UsdAssetClass } from '@/types';
import {
  AvgPositionSummary,
  calculateTargetAverage,
  formatIdr,
  formatUnits,
  formatUsd,
} from '@/utils/avgCalculator';

interface TargetAvgGoalSeekCardProps {
  market: AvgMarketType;
  assetClass?: UsdAssetClass;
  ticker: string;
  summary: AvgPositionSummary;
  includeFees: boolean;
  buyFeePct: number;
  currentPriceInput: string;
  showIdrPreview: boolean;
  usdIdrRate: number;
  onApplyTranche: (price: number, quantity: number) => void;
}

export const TargetAvgGoalSeekCard: React.FC<TargetAvgGoalSeekCardProps> = ({
  market,
  assetClass,
  ticker,
  summary,
  includeFees,
  buyFeePct,
  currentPriceInput,
  showIdrPreview,
  usdIdrRate,
  onApplyTranche,
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [plannedBuyPrice, setPlannedBuyPrice] = useState('');
  const [targetAvgPrice, setTargetAvgPrice] = useState('');

  const formatPrice = (val: number, ihsgDecimals = 2): string =>
    market === 'ihsg' ? formatIdr(val, ihsgDecimals) : formatUsd(val);

  const parsedCurrentPrice = Number(currentPriceInput);
  const hasCurrentPrice = Number.isFinite(parsedCurrentPrice) && parsedCurrentPrice > 0;

  const result = useMemo(
    () =>
      calculateTargetAverage({
        currentUnits: summary.totalUnits,
        currentNetCost: summary.totalNetCost,
        marketPrice: Number(plannedBuyPrice),
        targetAvg: Number(targetAvgPrice),
        market,
        includeFees,
        buyFeePct,
      }),
    [
      summary.totalUnits,
      summary.totalNetCost,
      plannedBuyPrice,
      targetAvgPrice,
      market,
      includeFees,
      buyFeePct,
    ]
  );

  const handleApply = () => {
    if (result.status !== 'ok') return;
    const buyPriceNum = Number(plannedBuyPrice);
    const qty =
      market === 'ihsg'
        ? result.requiredLots
        : Number(result.requiredUnits.toFixed(assetClass === 'us_stock' ? 4 : 8));
    if (qty > 0 && buyPriceNum > 0) {
      onApplyTranche(buyPriceNum, qty);
    }
  };

  return (
    <section className="ios-inset-grouped bg-surface shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-subtle/40 transition-colors min-h-[48px]"
      >
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-sm bg-accent-primary/10 text-accent-primary flex items-center justify-center flex-shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-display font-semibold text-ink">
              Target Average Goal-Seek
            </h2>
            <p className="text-[11px] text-ink-muted">
              Calculate exact {market === 'ihsg' ? 'lots & Rp budget' : 'units & USD capital'} needed to hit a target average
            </p>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-ink-muted flex-shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-ink-muted flex-shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t border-border-subtle space-y-3.5">
          {summary.totalUnits > 0 ? (
            <div className="text-[11px] text-ink-secondary bg-subtle/50 px-3 py-2 rounded-md border border-border-subtle flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span>
                Active baseline:{' '}
                <strong className="text-ink">
                  {market === 'ihsg'
                    ? `${summary.totalLots.toLocaleString('id-ID')} lot`
                    : `${formatUnits(summary.totalUnits, 'usd', assetClass)} ${ticker || 'units'}`}
                </strong>{' '}
                @ <strong className="text-ink">{formatPrice(summary.effectiveAvgPrice, 2)}</strong>
              </span>
              {hasCurrentPrice && (
                <button
                  type="button"
                  onClick={() => setPlannedBuyPrice(String(parsedCurrentPrice))}
                  className="text-accent-primary hover:underline font-semibold"
                >
                  Use market price ({formatPrice(parsedCurrentPrice, 2)})
                </button>
              )}
            </div>
          ) : (
            <div className="text-xs text-ink-muted bg-subtle/40 px-3 py-2.5 rounded-md border border-border-subtle">
              Add at least one valid buy entry above first to simulate reaching a new target average.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="goal-seek-buy-price"
                className="block text-xs font-medium text-ink-secondary mb-1"
              >
                Planned Buy Price ({market === 'ihsg' ? 'IDR' : 'USD'})
              </label>
              <input
                id="goal-seek-buy-price"
                type="number"
                min="0"
                step="any"
                value={plannedBuyPrice}
                onChange={(e) => setPlannedBuyPrice(e.target.value)}
                placeholder={market === 'ihsg' ? 'e.g. 8200' : 'e.g. 72000'}
                className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
              />
            </div>

            <div>
              <label
                htmlFor="goal-seek-target-avg"
                className="block text-xs font-medium text-ink-secondary mb-1"
              >
                Desired Target Average ({market === 'ihsg' ? 'IDR' : 'USD'})
              </label>
              <input
                id="goal-seek-target-avg"
                type="number"
                min="0"
                step="any"
                value={targetAvgPrice}
                onChange={(e) => setTargetAvgPrice(e.target.value)}
                placeholder={market === 'ihsg' ? 'e.g. 8800' : 'e.g. 80000'}
                className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
              />
            </div>
          </div>

          {result.status === 'invalid' && (
            <div
              role="alert"
              className="p-3 rounded-md bg-status-warning/10 border border-status-warning/30 text-status-warning text-xs flex items-start space-x-2"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{result.reason}</span>
            </div>
          )}

          {result.status === 'ok' && (
            <div
              data-testid="goal-seek-result"
              className="p-3.5 rounded-md bg-subtle/50 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                <div>
                  <div className="text-[11px] text-ink-muted font-medium">
                    Required Buy ({result.direction === 'down' ? 'Avg Down' : 'Avg Up'})
                  </div>
                  <div className="text-sm font-display font-bold text-ink tabular-nums mt-0.5">
                    {market === 'ihsg'
                      ? `${result.requiredLots.toLocaleString('id-ID')} lot`
                      : `${formatUnits(result.requiredUnits, 'usd', assetClass)} ${ticker || 'units'}`}
                  </div>
                  {market === 'ihsg' && (
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      {formatUnits(result.requiredUnits, 'ihsg')} shares
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] text-ink-muted font-medium">Capital Needed</div>
                  <div className="text-sm font-display font-bold text-accent-primary tabular-nums mt-0.5">
                    {formatPrice(result.requiredNetCost, 0)}
                  </div>
                  {market === 'usd' && showIdrPreview && usdIdrRate > 0 && (
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      ≈ {formatIdr(result.requiredNetCost * usdIdrRate)}
                    </div>
                  )}
                  {includeFees && result.requiredBuyFee > 0 && (
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      Incl. {formatPrice(result.requiredBuyFee, 0)} fee
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] text-ink-muted font-medium">Projected New Avg</div>
                  <div className="text-sm font-display font-bold text-ink tabular-nums mt-0.5">
                    {formatPrice(result.projectedAvgPrice, 2)}
                  </div>
                  <div className="text-[11px] text-ink-muted tabular-nums">
                    Total:{' '}
                    {market === 'ihsg'
                      ? `${result.projectedTotalLots.toLocaleString('id-ID')} lot`
                      : formatUnits(result.projectedTotalUnits, 'usd', assetClass)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApply}
                className="ios-btn ios-btn-primary rounded-md text-xs font-semibold px-3.5 py-2 min-h-[44px] flex-shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Buy Tranche</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
