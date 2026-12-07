import React, { useMemo, useState } from 'react';
import { BookmarkCheck, Search, Trash2, ArrowUpRight, FolderOpen } from 'lucide-react';
import { AvgMarketType, AvgPositionItem } from '@/types';
import {
  calculateAvgPositionSummary,
  formatIdr,
  formatPercent,
  formatUnits,
  formatUsd,
} from '@/utils/avgCalculator';

interface SavedPositionsPanelProps {
  positions: AvgPositionItem[];
  activePositionId: string | null;
  showIdrPreview: boolean;
  usdIdrRate: number;
  onLoadPosition: (position: AvgPositionItem) => void;
  onDeletePosition: (id: string) => void;
}

export const SavedPositionsPanel: React.FC<SavedPositionsPanelProps> = ({
  positions,
  activePositionId,
  showIdrPreview,
  usdIdrRate,
  onLoadPosition,
  onDeletePosition,
}) => {
  const [marketFilter, setMarketFilter] = useState<'all' | AvgMarketType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { enrichedPositions, portfolioStats } = useMemo(() => {
    let ihsgCost = 0;
    let ihsgPnl = 0;
    let ihsgPnlCostBase = 0;
    let ihsgCount = 0;

    let usdCost = 0;
    let usdPnl = 0;
    let usdPnlCostBase = 0;
    let usdCount = 0;

    const enriched = positions
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((pos) => {
        const summary = calculateAvgPositionSummary({
          entries: pos.entries,
          market: pos.market,
          includeFees: pos.includeFees,
          buyFeePct: pos.buyFeePct,
          sellFeePct: pos.sellFeePct,
          currentPrice: pos.currentPrice,
        });

        if (pos.market === 'ihsg') {
          ihsgCount += 1;
          ihsgCost += summary.totalNetCost;
          if (summary.pnl) {
            ihsgPnl += summary.pnl.unrealizedPnl;
            ihsgPnlCostBase += summary.totalNetCost;
          }
        } else {
          usdCount += 1;
          usdCost += summary.totalNetCost;
          if (summary.pnl) {
            usdPnl += summary.pnl.unrealizedPnl;
            usdPnlCostBase += summary.totalNetCost;
          }
        }

        return { pos, summary };
      });

    return {
      enrichedPositions: enriched,
      portfolioStats: {
        ihsgCount,
        ihsgCost,
        ihsgPnl,
        ihsgHasPnl: ihsgPnlCostBase > 0,
        usdCount,
        usdCost,
        usdPnl,
        usdHasPnl: usdPnlCostBase > 0,
      },
    };
  }, [positions]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPositions.filter(({ pos }) => {
      if (marketFilter !== 'all' && pos.market !== marketFilter) return false;
      if (!q) return true;
      return (
        pos.ticker.toLowerCase().includes(q) ||
        (pos.name && pos.name.toLowerCase().includes(q))
      );
    });
  }, [enrichedPositions, marketFilter, searchQuery]);

  return (
    <aside className="ios-inset-grouped bg-surface shadow-sm overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <BookmarkCheck className="w-4 h-4 text-accent-primary" />
          <h2 className="text-sm font-display font-semibold text-ink">
            Saved Positions
          </h2>
        </div>
        <span className="text-[11px] font-mono text-ink-muted tabular-nums">
          {positions.length} saved
        </span>
      </div>

      {/* Portfolio Summary Strip */}
      {positions.length > 0 && (
        <div
          data-testid="portfolio-summary-strip"
          className="px-4 py-3 bg-subtle/40 border-b border-border-subtle space-y-2"
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Portfolio Cost Summary
          </div>
          <div className="grid grid-cols-1 gap-2">
            {(marketFilter === 'all' || marketFilter === 'ihsg') && portfolioStats.ihsgCount > 0 && (
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-ink-secondary font-medium">
                  IHSG ({portfolioStats.ihsgCount})
                </span>
                <div className="text-right">
                  <div className="font-semibold text-ink">
                    {formatIdr(portfolioStats.ihsgCost)}
                  </div>
                  {portfolioStats.ihsgHasPnl && (
                    <div
                      className={`text-[11px] font-medium ${
                        portfolioStats.ihsgPnl >= 0 ? 'text-status-success' : 'text-status-danger'
                      }`}
                    >
                      P/L: {portfolioStats.ihsgPnl > 0 ? '+' : ''}
                      {formatIdr(portfolioStats.ihsgPnl)}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(marketFilter === 'all' || marketFilter === 'usd') && portfolioStats.usdCount > 0 && (
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-ink-secondary font-medium">
                  USD Assets ({portfolioStats.usdCount})
                </span>
                <div className="text-right">
                  <div className="font-semibold text-ink">
                    {formatUsd(portfolioStats.usdCost)}
                    {showIdrPreview && usdIdrRate > 0 && (
                      <span className="text-[11px] text-ink-muted font-normal ml-1">
                        ({formatIdr(portfolioStats.usdCost * usdIdrRate)})
                      </span>
                    )}
                  </div>
                  {portfolioStats.usdHasPnl && (
                    <div
                      className={`text-[11px] font-medium ${
                        portfolioStats.usdPnl >= 0 ? 'text-status-success' : 'text-status-danger'
                      }`}
                    >
                      P/L: {portfolioStats.usdPnl > 0 ? '+' : ''}
                      {formatUsd(portfolioStats.usdPnl)}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search & Market Filter */}
      <div className="p-3 border-b border-border-subtle space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search saved positions"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter ticker (e.g. BBCA, BTC, SPY)..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary min-h-[40px]"
          />
        </div>

        <div className="ios-segmented w-full grid grid-cols-3 p-0.5">
          <button
            type="button"
            onClick={() => setMarketFilter('all')}
            className={`ios-segmented-item text-center text-xs ${
              marketFilter === 'all' ? 'ios-segmented-item-active font-semibold' : ''
            }`}
          >
            All ({positions.length})
          </button>
          <button
            type="button"
            onClick={() => setMarketFilter('ihsg')}
            className={`ios-segmented-item text-center text-xs ${
              marketFilter === 'ihsg' ? 'ios-segmented-item-active font-semibold' : ''
            }`}
          >
            IHSG ({portfolioStats.ihsgCount})
          </button>
          <button
            type="button"
            onClick={() => setMarketFilter('usd')}
            className={`ios-segmented-item text-center text-xs ${
              marketFilter === 'usd' ? 'ios-segmented-item-active font-semibold' : ''
            }`}
          >
            USD ({portfolioStats.usdCount})
          </button>
        </div>
      </div>

      {/* Positions List */}
      <div className="divide-y divide-border-subtle max-h-[460px] overflow-y-auto">
        {filteredPositions.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <FolderOpen className="w-6 h-6 text-ink-muted mx-auto opacity-70" />
            <div className="text-xs font-medium text-ink-secondary">
              {positions.length === 0
                ? 'No saved positions yet'
                : 'No positions match your filter'}
            </div>
            <p className="text-[11px] text-ink-muted max-w-[260px] mx-auto">
              {positions.length === 0
                ? 'Enter a ticker like BBCA, BTC, SPY, or QQQ and click Save Position to track and sync it across sessions.'
                : 'Try clearing the search query or switching market filter.'}
            </p>
          </div>
        ) : (
          filteredPositions.map(({ pos, summary }) => {
            const isLoaded = activePositionId === pos.id;
            const marketTag =
              pos.market === 'ihsg'
                ? 'IHSG'
                : pos.assetClass === 'us_stock'
                ? 'US ETF/Stock'
                : 'Crypto';

            return (
              <div
                key={pos.id}
                className={`p-3.5 transition-colors flex items-center justify-between gap-2 ${
                  isLoaded ? 'bg-accent-tint' : 'hover:bg-subtle/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onLoadPosition(pos)}
                  className="flex-1 min-w-0 text-left space-y-1 focus:outline-none"
                >
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="font-display font-bold text-xs text-ink tracking-tight">
                      {pos.ticker}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-subtle text-ink-secondary">
                      {marketTag}
                    </span>
                    {isLoaded && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-accent-primary/15 text-accent-primary">
                        Loaded
                      </span>
                    )}
                    {summary.pnl && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full tabular-nums ${
                          summary.pnl.unrealizedPnl >= 0
                            ? 'bg-status-success/10 text-status-success'
                            : 'bg-status-danger/10 text-status-danger'
                        }`}
                      >
                        {formatPercent(summary.pnl.unrealizedPnlPct)}
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-ink-secondary tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      Avg:{' '}
                      <strong className="text-ink">
                        {pos.market === 'ihsg'
                          ? formatIdr(summary.effectiveAvgPrice, 2)
                          : formatUsd(summary.effectiveAvgPrice)}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {pos.market === 'ihsg'
                        ? `${summary.totalLots.toLocaleString('id-ID')} lot`
                        : `${formatUnits(summary.totalUnits, 'usd', pos.assetClass)}`}
                    </span>
                    <span>•</span>
                    <span>
                      {pos.market === 'ihsg'
                        ? formatIdr(summary.totalNetCost)
                        : formatUsd(summary.totalNetCost)}
                    </span>
                  </div>
                </button>

                <div className="flex items-center space-x-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadPosition(pos)}
                    aria-label={`Load ${pos.ticker}`}
                    title={`Load ${pos.ticker}`}
                    className="p-2 rounded-md text-ink-secondary hover:text-accent-primary hover:bg-surface transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePosition(pos.id)}
                    aria-label={`Delete ${pos.ticker}`}
                    title={`Delete ${pos.ticker}`}
                    className="p-2 rounded-md text-ink-muted hover:text-status-danger hover:bg-status-danger/10 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
