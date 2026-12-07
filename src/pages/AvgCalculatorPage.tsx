import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calculator,
  Plus,
  Trash2,
  Copy,
  RefreshCw,
  Save,
  RotateCcw,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  BookmarkPlus,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { dataService } from '@/services/dataService';
import { fetchCryptoUsdPrice, fetchUsdIdrRate } from '@/services/marketPriceService';
import {
  AvgBuyEntry,
  AvgEntryInputMode,
  AvgMarketType,
  AvgPositionItem,
  UsdAssetClass,
} from '@/types';
import {
  calculateAvgPositionSummary,
  DEFAULT_IHSG_BUY_FEE_PCT,
  DEFAULT_IHSG_SELL_FEE_PCT,
  DEFAULT_USD_BUY_FEE_PCT,
  DEFAULT_USD_IDR_RATE,
  DEFAULT_USD_SELL_FEE_PCT,
  formatIdr,
  formatUnits,
  formatUsd,
  IHSG_PRESET_TICKERS,
  IHSG_SHARES_PER_LOT,
  USD_PRESET_TICKERS,
} from '@/utils/avgCalculator';
import { generateSecureId } from '@/utils/security';
import { AvgSummaryCards } from '@/components/avg/AvgSummaryCards';
import { TargetAvgGoalSeekCard } from '@/components/avg/TargetAvgGoalSeekCard';
import { SavedPositionsPanel } from '@/components/avg/SavedPositionsPanel';

interface DraftEntry {
  id: string;
  label: string;
  inputMode: AvgEntryInputMode;
  priceInput: string;
  quantityInput: string;
  budgetInput: string;
}

interface MarketDraft {
  activePositionId: string | null;
  ticker: string;
  name: string;
  assetClass: UsdAssetClass;
  includeFees: boolean;
  buyFeePctInput: string;
  sellFeePctInput: string;
  currentPriceInput: string;
  entries: DraftEntry[];
}

const USD_IDR_STORAGE_KEY = 'superapps_usd_idr_rate';
const SHOW_IDR_PREVIEW_STORAGE_KEY = 'superapps_show_idr_preview';

function createDraftEntry(label: string, inputMode: AvgEntryInputMode = 'quantity'): DraftEntry {
  return {
    id: generateSecureId('entry', 6),
    label,
    inputMode,
    priceInput: '',
    quantityInput: '',
    budgetInput: '',
  };
}

function createInitialDraft(market: AvgMarketType): MarketDraft {
  if (market === 'ihsg') {
    return {
      activePositionId: null,
      ticker: '',
      name: '',
      assetClass: 'crypto',
      includeFees: true,
      buyFeePctInput: String(DEFAULT_IHSG_BUY_FEE_PCT),
      sellFeePctInput: String(DEFAULT_IHSG_SELL_FEE_PCT),
      currentPriceInput: '',
      entries: [
        createDraftEntry('Existing Position', 'quantity'),
        createDraftEntry('Buy #2', 'quantity'),
      ],
    };
  }
  return {
    activePositionId: null,
    ticker: 'BTC',
    name: '',
    assetClass: 'crypto',
    includeFees: false,
    buyFeePctInput: String(DEFAULT_USD_BUY_FEE_PCT),
    sellFeePctInput: String(DEFAULT_USD_SELL_FEE_PCT),
    currentPriceInput: '',
    entries: [
      createDraftEntry('Existing Position', 'quantity'),
      createDraftEntry('Buy #2', 'quantity'),
    ],
  };
}

function readStoredUsdIdrRate(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return String(DEFAULT_USD_IDR_RATE);
  }
  try {
    const raw = localStorage.getItem(USD_IDR_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return String(parsed);
      }
    }
  } catch {
    // ignore
  }
  return String(DEFAULT_USD_IDR_RATE);
}

function readStoredShowIdrPreview(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const raw = localStorage.getItem(SHOW_IDR_PREVIEW_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

export const AvgCalculatorPage: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.uid || 'guest-default';
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMarketParam = searchParams.get('market') === 'usd' ? 'usd' : 'ihsg';
  const [activeMarket, setActiveMarket] = useState<AvgMarketType>(initialMarketParam);

  const [drafts, setDrafts] = useState<Record<AvgMarketType, MarketDraft>>(() => ({
    ihsg: createInitialDraft('ihsg'),
    usd: createInitialDraft('usd'),
  }));

  const [usdIdrRateInput, setUsdIdrRateInput] = useState<string>(readStoredUsdIdrRate);
  const [showIdrPreview, setShowIdrPreview] = useState<boolean>(readStoredShowIdrPreview);
  const [showFeeSettings, setShowFeeSettings] = useState<boolean>(true);

  const [savedPositions, setSavedPositions] = useState<AvgPositionItem[]>([]);
  const [isFetchingCrypto, setIsFetchingCrypto] = useState(false);
  const [isFetchingFx, setIsFetchingFx] = useState(false);
  const [fetchNotice, setFetchNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Sync URL ?market=... changes (e.g., from Command Palette)
  useEffect(() => {
    const param = searchParams.get('market');
    if (param === 'ihsg' || param === 'usd') {
      setActiveMarket(param);
    }
  }, [searchParams]);

  // Subscribe to saved positions (Firestore or localStorage)
  useEffect(() => {
    const unsub = dataService.subscribeToAvgPositions(userId, setSavedPositions);
    return () => unsub();
  }, [userId]);

  // Persist USD/IDR rate & preview preference locally
  useEffect(() => {
    try {
      const rateNum = Number(usdIdrRateInput);
      if (Number.isFinite(rateNum) && rateNum > 0) {
        localStorage.setItem(USD_IDR_STORAGE_KEY, String(rateNum));
      }
      localStorage.setItem(SHOW_IDR_PREVIEW_STORAGE_KEY, String(showIdrPreview));
    } catch {
      // ignore
    }
  }, [usdIdrRateInput, showIdrPreview]);

  const draft = drafts[activeMarket];

  const updateCurrentDraft = (updater: (prev: MarketDraft) => MarketDraft) => {
    setDrafts((prev) => ({
      ...prev,
      [activeMarket]: updater(prev[activeMarket]),
    }));
  };

  const handleMarketChange = (market: AvgMarketType) => {
    setActiveMarket(market);
    setFetchNotice(null);
    setSaveFeedback(null);
    if (searchParams.get('market') !== market) {
      setSearchParams({ market }, { replace: true });
    }
  };

  const parsedBuyFeePct = Math.min(25, Math.max(0, Number(draft.buyFeePctInput) || 0));
  const parsedSellFeePct = Math.min(25, Math.max(0, Number(draft.sellFeePctInput) || 0));
  const parsedCurrentPrice = Number(draft.currentPriceInput);
  const validCurrentPrice =
    Number.isFinite(parsedCurrentPrice) && parsedCurrentPrice > 0 ? parsedCurrentPrice : undefined;
  const parsedUsdIdrRate = Number(usdIdrRateInput);
  const validUsdIdrRate =
    Number.isFinite(parsedUsdIdrRate) && parsedUsdIdrRate > 0 ? parsedUsdIdrRate : 0;

  const avgEntries: AvgBuyEntry[] = useMemo(
    () =>
      draft.entries.map((entry) => ({
        id: entry.id,
        label: entry.label.trim() || undefined,
        inputMode: entry.inputMode,
        price: Number(entry.priceInput) || 0,
        quantity: Number(entry.quantityInput) || 0,
        budget: Number(entry.budgetInput) || 0,
      })),
    [draft.entries]
  );

  const summary = useMemo(
    () =>
      calculateAvgPositionSummary({
        entries: avgEntries,
        market: activeMarket,
        includeFees: draft.includeFees,
        buyFeePct: parsedBuyFeePct,
        sellFeePct: parsedSellFeePct,
        currentPrice: validCurrentPrice,
      }),
    [avgEntries, activeMarket, draft.includeFees, parsedBuyFeePct, parsedSellFeePct, validCurrentPrice]
  );

  const handleEntryChange = (entryId: string, patch: Partial<DraftEntry>) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
    }));
  };

  const handleAddEntry = () => {
    updateCurrentDraft((prev) => ({
      ...prev,
      entries: [...prev.entries, createDraftEntry(`Buy #${prev.entries.length + 1}`, 'quantity')],
    }));
  };

  const handleDuplicateEntry = (entry: DraftEntry) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      entries: [
        ...prev.entries,
        {
          ...entry,
          id: generateSecureId('entry', 6),
          label: `${entry.label || 'Buy'} (Copy)`,
        },
      ],
    }));
  };

  const handleRemoveEntry = (entryId: string) => {
    updateCurrentDraft((prev) => {
      if (prev.entries.length <= 1) return prev;
      return {
        ...prev,
        entries: prev.entries.filter((e) => e.id !== entryId),
      };
    });
  };

  const handleApplyGoalSeekTranche = (price: number, quantity: number) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      entries: [
        ...prev.entries,
        {
          id: generateSecureId('entry', 6),
          label: 'Goal-Seek Buy',
          inputMode: 'quantity',
          priceInput: String(price),
          quantityInput: String(quantity),
          budgetInput: '',
        },
      ],
    }));
    setSaveFeedback({
      type: 'success',
      text: `Added Goal-Seek buy tranche (${quantity} ${activeMarket === 'ihsg' ? 'lot' : 'units'}).`,
    });
  };

  const handleFetchCryptoPrice = async () => {
    setIsFetchingCrypto(true);
    setFetchNotice(null);
    try {
      const res = await fetchCryptoUsdPrice(draft.ticker);
      updateCurrentDraft((prev) => ({
        ...prev,
        ticker: res.symbol,
        currentPriceInput: String(res.price),
      }));
      setFetchNotice({
        type: 'success',
        text: `Fetched ${res.symbol} spot price: ${formatUsd(res.price)} (${res.source}).`,
      });
    } catch (err: any) {
      setFetchNotice({
        type: 'error',
        text: err?.message || 'Unable to fetch live crypto price.',
      });
    } finally {
      setIsFetchingCrypto(false);
    }
  };

  const handleFetchUsdIdrRate = async () => {
    setIsFetchingFx(true);
    setFetchNotice(null);
    try {
      const res = await fetchUsdIdrRate();
      setUsdIdrRateInput(String(Math.round(res.rate)));
      setFetchNotice({
        type: 'success',
        text: `Updated USD/IDR rate: ${formatIdr(Math.round(res.rate))} (${res.source}).`,
      });
    } catch (err: any) {
      setFetchNotice({
        type: 'error',
        text: err?.message || 'Unable to fetch live USD/IDR rate.',
      });
    } finally {
      setIsFetchingFx(false);
    }
  };

  const handleResetForm = () => {
    updateCurrentDraft(() => createInitialDraft(activeMarket));
    setSaveFeedback(null);
    setFetchNotice(null);
  };

  const handleSavePosition = async (saveAsNew = false) => {
    const cleanTicker = draft.ticker.trim().toUpperCase();
    if (!cleanTicker) {
      setSaveFeedback({
        type: 'error',
        text: 'Enter a ticker symbol (e.g., BBCA, BTC, SPY) before saving.',
      });
      document.getElementById('avg-ticker-input')?.focus();
      return;
    }

    if (summary.validEntryCount === 0) {
      setSaveFeedback({
        type: 'error',
        text: 'Add at least one valid buy entry with price and quantity/budget.',
      });
      return;
    }

    const now = Date.now();
    const isUpdate = Boolean(draft.activePositionId && !saveAsNew);
    const existing = isUpdate
      ? savedPositions.find((p) => p.id === draft.activePositionId)
      : undefined;

    const payload: AvgPositionItem = {
      id: isUpdate && draft.activePositionId ? draft.activePositionId : generateSecureId('avg', 8),
      userId,
      market: activeMarket,
      ...(activeMarket === 'usd' ? { assetClass: draft.assetClass } : {}),
      ticker: cleanTicker,
      ...(draft.name.trim() ? { name: draft.name.trim() } : {}),
      entries: avgEntries,
      includeFees: draft.includeFees,
      buyFeePct: parsedBuyFeePct,
      sellFeePct: parsedSellFeePct,
      ...(validCurrentPrice !== undefined ? { currentPrice: validCurrentPrice } : {}),
      ...(activeMarket === 'usd' && validUsdIdrRate > 0 ? { usdIdrRate: validUsdIdrRate } : {}),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    try {
      const saved = await dataService.saveAvgPosition(userId, payload);
      updateCurrentDraft((prev) => ({
        ...prev,
        activePositionId: saved.id,
        ticker: saved.ticker,
      }));
      setSaveFeedback({
        type: 'success',
        text: isUpdate
          ? `Updated ${saved.ticker} position.`
          : `Saved ${saved.ticker} position to your workspace.`,
      });
    } catch (err: any) {
      setSaveFeedback({
        type: 'error',
        text: err?.message || 'Failed to save position.',
      });
    }
  };

  const handleLoadPosition = (pos: AvgPositionItem) => {
    const loadedEntries: DraftEntry[] =
      pos.entries.length > 0
        ? pos.entries.map((e, i) => ({
            id: e.id || generateSecureId('entry', 6),
            label: e.label || `Buy #${i + 1}`,
            inputMode: e.inputMode === 'budget' ? 'budget' : 'quantity',
            priceInput: e.price > 0 ? String(e.price) : '',
            quantityInput: e.quantity > 0 ? String(e.quantity) : '',
            budgetInput: e.budget && e.budget > 0 ? String(e.budget) : '',
          }))
        : [createDraftEntry('Buy #1', 'quantity')];

    setDrafts((prev) => ({
      ...prev,
      [pos.market]: {
        activePositionId: pos.id,
        ticker: pos.ticker,
        name: pos.name || '',
        assetClass: pos.assetClass === 'us_stock' ? 'us_stock' : 'crypto',
        includeFees: Boolean(pos.includeFees),
        buyFeePctInput: String(pos.buyFeePct ?? 0),
        sellFeePctInput: String(pos.sellFeePct ?? 0),
        currentPriceInput: pos.currentPrice ? String(pos.currentPrice) : '',
        entries: loadedEntries,
      },
    }));

    if (pos.usdIdrRate && pos.usdIdrRate > 0) {
      setUsdIdrRateInput(String(pos.usdIdrRate));
    }

    handleMarketChange(pos.market);
    setSaveFeedback({
      type: 'success',
      text: `Loaded ${pos.ticker} (${pos.market === 'ihsg' ? 'IHSG' : 'USD Assets'}).`,
    });
  };

  const handleDeletePosition = async (id: string) => {
    await dataService.deleteAvgPosition(userId, id);
    setDrafts((prev) => ({
      ihsg:
        prev.ihsg.activePositionId === id ? { ...prev.ihsg, activePositionId: null } : prev.ihsg,
      usd: prev.usd.activePositionId === id ? { ...prev.usd, activePositionId: null } : prev.usd,
    }));
    setSaveFeedback({
      type: 'success',
      text: 'Deleted saved position.',
    });
  };

  const formatMoney = (val: number, ihsgDecimals = 0): string =>
    activeMarket === 'ihsg' ? formatIdr(val, ihsgDecimals) : formatUsd(val);

  return (
    <div className="space-y-4 font-sans">
      {/* Page Header & Market Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center space-x-1.5 text-xs font-semibold text-accent-primary uppercase tracking-wider mb-0.5">
            <Calculator className="w-3.5 h-3.5" />
            <span>Investment Tools</span>
          </div>
          <h1 className="text-2xl font-display font-bold text-ink tracking-tight">
            Avg Calculator
          </h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Multi-tranche average price, Goal-Seek, and break-even calculator for IHSG (IDR/Lot) &amp; USD Assets (BTC, SPY, QQQ).
          </p>
        </div>

        {/* Market Tabs */}
        <div
          role="tablist"
          aria-label="Asset Market Selector"
          className="ios-segmented p-1 bg-subtle/90 rounded-md border border-border-subtle self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMarket === 'ihsg'}
            onClick={() => handleMarketChange('ihsg')}
            className={`ios-segmented-item min-h-[38px] text-xs ${
              activeMarket === 'ihsg' ? 'ios-segmented-item-active font-semibold' : ''
            }`}
          >
            IHSG Stocks (IDR / Lot)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMarket === 'usd'}
            onClick={() => handleMarketChange('usd')}
            className={`ios-segmented-item min-h-[38px] text-xs ${
              activeMarket === 'usd' ? 'ios-segmented-item-active font-semibold' : ''
            }`}
          >
            USD Assets (BTC, SPY, QQQ)
          </button>
        </div>
      </div>

      {/* Main Responsive Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left / Primary Calculator Column */}
        <div className="xl:col-span-8 space-y-4">
          {/* Position Configuration Card */}
          <section className="ios-inset-grouped bg-surface shadow-sm p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              {/* Ticker Input */}
              <div className={activeMarket === 'usd' ? 'sm:col-span-4' : 'sm:col-span-5'}>
                <label
                  htmlFor="avg-ticker-input"
                  className="block text-xs font-medium text-ink-secondary mb-1"
                >
                  {activeMarket === 'ihsg' ? 'Stock Ticker (IDX)' : 'Asset Ticker (USD)'}
                </label>
                <input
                  id="avg-ticker-input"
                  type="text"
                  value={draft.ticker}
                  onChange={(e) =>
                    updateCurrentDraft((prev) => ({
                      ...prev,
                      ticker: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder={activeMarket === 'ihsg' ? 'e.g. BBCA, BBRI' : 'e.g. BTC, SPY, QQQ'}
                  className="w-full px-3 py-2 text-xs font-semibold uppercase rounded-md border border-border-default bg-canvas text-ink placeholder:text-ink-muted placeholder:normal-case placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary min-h-[44px]"
                />
              </div>

              {/* USD Asset Class Toggle */}
              {activeMarket === 'usd' && (
                <div className="sm:col-span-3">
                  <span className="block text-xs font-medium text-ink-secondary mb-1">
                    Asset Type
                  </span>
                  <div className="ios-segmented w-full grid grid-cols-2 p-1 min-h-[44px]">
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentDraft((prev) => ({ ...prev, assetClass: 'crypto' }))
                      }
                      className={`ios-segmented-item text-center text-xs ${
                        draft.assetClass === 'crypto' ? 'ios-segmented-item-active font-semibold' : ''
                      }`}
                    >
                      Crypto
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentDraft((prev) => ({ ...prev, assetClass: 'us_stock' }))
                      }
                      className={`ios-segmented-item text-center text-xs ${
                        draft.assetClass === 'us_stock'
                          ? 'ios-segmented-item-active font-semibold'
                          : ''
                      }`}
                    >
                      US ETF/Stock
                    </button>
                  </div>
                </div>
              )}

              {/* Current Market Price Input + Optional Crypto Fetch */}
              <div className={activeMarket === 'usd' ? 'sm:col-span-5' : 'sm:col-span-7'}>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="avg-current-price-input"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Current Market Price ({activeMarket === 'ihsg' ? 'IDR' : 'USD'})
                  </label>
                  <span className="text-[10px] text-ink-muted">
                    {activeMarket === 'ihsg'
                      ? 'Manual IDX entry'
                      : draft.assetClass === 'crypto'
                      ? 'Optional live spot'
                      : 'Manual US ETF/Stock'}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    id="avg-current-price-input"
                    type="number"
                    min="0"
                    step="any"
                    value={draft.currentPriceInput}
                    onChange={(e) =>
                      updateCurrentDraft((prev) => ({
                        ...prev,
                        currentPriceInput: e.target.value,
                      }))
                    }
                    placeholder={
                      activeMarket === 'ihsg'
                        ? 'Optional e.g. 9200'
                        : draft.assetClass === 'crypto'
                        ? 'Optional e.g. 88500'
                        : 'Optional e.g. 595'
                    }
                    className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
                  />

                  {activeMarket === 'usd' && draft.assetClass === 'crypto' && (
                    <button
                      type="button"
                      onClick={handleFetchCryptoPrice}
                      disabled={isFetchingCrypto}
                      className="ios-btn ios-btn-secondary rounded-md text-xs font-semibold px-3 min-h-[44px] flex-shrink-0 disabled:opacity-50"
                      title="Fetch live spot price for crypto ticker"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isFetchingCrypto ? 'animate-spin' : ''}`}
                      />
                      <span>{isFetchingCrypto ? 'Fetching' : 'Fetch Live'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Ticker Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-ink-muted mr-1">Quick picks:</span>
              {activeMarket === 'ihsg'
                ? IHSG_PRESET_TICKERS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => updateCurrentDraft((prev) => ({ ...prev, ticker: sym }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border transition-colors min-h-[28px] ${
                        draft.ticker === sym
                          ? 'bg-accent-primary text-on-accent border-accent-primary'
                          : 'bg-subtle/60 text-ink-secondary border-border-subtle hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      {sym}
                    </button>
                  ))
                : USD_PRESET_TICKERS.map((preset) => (
                    <button
                      key={preset.ticker}
                      type="button"
                      onClick={() =>
                        updateCurrentDraft((prev) => ({
                          ...prev,
                          ticker: preset.ticker,
                          assetClass: preset.assetClass,
                        }))
                      }
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border transition-colors min-h-[28px] ${
                        draft.ticker === preset.ticker
                          ? 'bg-accent-primary text-on-accent border-accent-primary'
                          : 'bg-subtle/60 text-ink-secondary border-border-subtle hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      {preset.ticker}
                    </button>
                  ))}
            </div>

            {/* Live Fetch Feedback Notice */}
            {fetchNotice && (
              <div
                role={fetchNotice.type === 'error' ? 'alert' : 'status'}
                className={`p-2.5 rounded-md text-xs flex items-center space-x-2 border ${
                  fetchNotice.type === 'success'
                    ? 'bg-status-success/10 border-status-success/30 text-status-success'
                    : 'bg-status-danger/10 border-status-danger/30 text-status-danger'
                }`}
              >
                {fetchNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <span>{fetchNotice.text}</span>
              </div>
            )}

            {/* Broker Fee & FX Settings Accordion */}
            <div className="pt-2 border-t border-border-subtle">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowFeeSettings((prev) => !prev)}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold text-ink-secondary hover:text-ink min-h-[32px]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent-primary" />
                  <span>
                    Fees &amp; {activeMarket === 'usd' ? 'USD/IDR Preview' : 'Lot Rules'}
                  </span>
                </button>

                <div className="flex items-center space-x-3 text-[11px] text-ink-muted tabular-nums">
                  <span>
                    {draft.includeFees
                      ? `Fee: ${parsedBuyFeePct}% buy / ${parsedSellFeePct}% sell`
                      : 'Gross mode (fees off)'}
                  </span>
                  {activeMarket === 'ihsg' && <span>1 lot = {IHSG_SHARES_PER_LOT} shares</span>}
                </div>
              </div>

              {showFeeSettings && (
                <div className="mt-3 pt-3 border-t border-border-subtle/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <label className="flex items-center space-x-2.5 cursor-pointer p-2.5 bg-subtle/40 rounded-md border border-border-subtle min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={draft.includeFees}
                      onChange={(e) =>
                        updateCurrentDraft((prev) => ({
                          ...prev,
                          includeFees: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-accent-primary rounded"
                    />
                    <span className="text-xs font-medium text-ink">Include Broker Fees</span>
                  </label>

                  <div>
                    <label
                      htmlFor="avg-buy-fee-input"
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Buy Fee (%)
                    </label>
                    <input
                      id="avg-buy-fee-input"
                      type="number"
                      min="0"
                      max="25"
                      step="0.01"
                      disabled={!draft.includeFees}
                      value={draft.buyFeePctInput}
                      onChange={(e) =>
                        updateCurrentDraft((prev) => ({
                          ...prev,
                          buyFeePctInput: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink disabled:opacity-50 tabular-nums min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="avg-sell-fee-input"
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Sell Fee (%)
                    </label>
                    <input
                      id="avg-sell-fee-input"
                      type="number"
                      min="0"
                      max="25"
                      step="0.01"
                      disabled={!draft.includeFees}
                      value={draft.sellFeePctInput}
                      onChange={(e) =>
                        updateCurrentDraft((prev) => ({
                          ...prev,
                          sellFeePctInput: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink disabled:opacity-50 tabular-nums min-h-[44px]"
                    />
                  </div>

                  {activeMarket === 'usd' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="avg-usd-idr-input"
                          className="text-[11px] font-medium text-ink-secondary"
                        >
                          USD/IDR Preview
                        </label>
                        <label className="inline-flex items-center space-x-1 text-[11px] text-ink-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showIdrPreview}
                            onChange={(e) => setShowIdrPreview(e.target.checked)}
                            className="w-3.5 h-3.5 accent-accent-primary rounded"
                          />
                          <span>Show Rp</span>
                        </label>
                      </div>
                      <div className="flex items-center space-x-1.5">
                        <input
                          id="avg-usd-idr-input"
                          type="number"
                          min="1"
                          step="any"
                          disabled={!showIdrPreview}
                          value={usdIdrRateInput}
                          onChange={(e) => setUsdIdrRateInput(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs rounded-md border border-border-default bg-canvas text-ink disabled:opacity-50 tabular-nums min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={handleFetchUsdIdrRate}
                          disabled={isFetchingFx}
                          aria-label="Fetch USD/IDR rate"
                          title="Fetch live USD/IDR rate"
                          className="ios-btn ios-btn-secondary rounded-md px-2.5 text-xs min-h-[44px] flex-shrink-0"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${isFetchingFx ? 'animate-spin' : ''}`}
                          />
                          <span className="hidden sm:inline">FX</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 4 KPI Summary Cards */}
          <AvgSummaryCards
            market={activeMarket}
            assetClass={activeMarket === 'usd' ? draft.assetClass : undefined}
            ticker={draft.ticker}
            summary={summary}
            includeFees={draft.includeFees}
            showIdrPreview={showIdrPreview}
            usdIdrRate={validUsdIdrRate}
          />

          {/* Buy Entries Builder */}
          <section className="ios-inset-grouped bg-surface shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <div>
                <h2 className="text-sm font-display font-semibold text-ink">
                  Buy Entries ({draft.entries.length})
                </h2>
                <p className="text-[11px] text-ink-muted">
                  Enter each existing holding or planned buy tranche by{' '}
                  {activeMarket === 'ihsg' ? 'Lots or Rp Budget' : 'Units or USD Budget'}.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddEntry}
                className="ios-btn ios-btn-primary rounded-md text-xs font-semibold px-3 py-2 min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Buy Entry</span>
              </button>
            </div>

            <div className="space-y-3">
              {draft.entries.map((entry, idx) => {
                const resolved = summary.resolvedEntries[idx];
                const budgetNum = Number(entry.budgetInput) || 0;
                const priceNum = Number(entry.priceInput) || 0;
                const ihsgBudgetTooLow =
                  activeMarket === 'ihsg' &&
                  entry.inputMode === 'budget' &&
                  priceNum > 0 &&
                  budgetNum > 0 &&
                  resolved?.lots === 0;

                return (
                  <div
                    key={entry.id}
                    data-testid={`buy-entry-row-${idx}`}
                    className="p-3.5 rounded-lg border border-border-subtle bg-subtle/30 space-y-3"
                  >
                    {/* Row Header: Label, Mode Switch, Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 flex-1 min-w-[160px]">
                        <span className="w-6 h-6 rounded-full bg-accent-primary/10 text-accent-primary text-[11px] font-mono font-bold flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          aria-label={`Entry ${idx + 1} label`}
                          value={entry.label}
                          onChange={(e) => handleEntryChange(entry.id, { label: e.target.value })}
                          placeholder={`Buy #${idx + 1}`}
                          className="w-full max-w-[200px] px-2.5 py-1 text-xs font-medium rounded-md border border-border-subtle bg-surface text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent-primary min-h-[34px]"
                        />
                      </div>

                      <div className="flex items-center space-x-2">
                        <div className="ios-segmented p-0.5 bg-subtle rounded-sm">
                          <button
                            type="button"
                            onClick={() =>
                              handleEntryChange(entry.id, { inputMode: 'quantity' })
                            }
                            className={`ios-segmented-item text-[11px] px-2.5 py-1 ${
                              entry.inputMode === 'quantity'
                                ? 'ios-segmented-item-active font-semibold'
                                : ''
                            }`}
                          >
                            {activeMarket === 'ihsg' ? 'Lots' : 'Units'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleEntryChange(entry.id, { inputMode: 'budget' })
                            }
                            className={`ios-segmented-item text-[11px] px-2.5 py-1 ${
                              entry.inputMode === 'budget'
                                ? 'ios-segmented-item-active font-semibold'
                                : ''
                            }`}
                          >
                            {activeMarket === 'ihsg' ? 'Budget Rp' : 'Budget $'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDuplicateEntry(entry)}
                          aria-label={`Duplicate entry ${idx + 1}`}
                          title="Duplicate entry"
                          className="p-2 rounded-md text-ink-secondary hover:text-ink hover:bg-surface transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={draft.entries.length <= 1}
                          onClick={() => handleRemoveEntry(entry.id)}
                          aria-label={`Remove entry ${idx + 1}`}
                          title="Remove entry"
                          className="p-2 rounded-md text-ink-muted hover:text-status-danger hover:bg-status-danger/10 transition-colors disabled:opacity-30 min-h-[36px] min-w-[36px] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Row Numeric Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`entry-price-${entry.id}`}
                          className="block text-[11px] font-medium text-ink-secondary mb-1"
                        >
                          Buy Price ({activeMarket === 'ihsg' ? 'IDR / share' : 'USD / unit'})
                        </label>
                        <input
                          id={`entry-price-${entry.id}`}
                          aria-label={`Entry ${idx + 1} buy price`}
                          type="number"
                          min="0"
                          step="any"
                          value={entry.priceInput}
                          onChange={(e) =>
                            handleEntryChange(entry.id, { priceInput: e.target.value })
                          }
                          placeholder={activeMarket === 'ihsg' ? 'e.g. 9500' : 'e.g. 90000'}
                          className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-surface text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
                        />
                      </div>

                      {entry.inputMode === 'quantity' ? (
                        <div>
                          <label
                            htmlFor={`entry-qty-${entry.id}`}
                            className="block text-[11px] font-medium text-ink-secondary mb-1"
                          >
                            {activeMarket === 'ihsg'
                              ? 'Quantity (Lots · 1 lot = 100)'
                              : `Quantity (${draft.assetClass === 'us_stock' ? 'Shares' : 'Units/Coins'})`}
                          </label>
                          <input
                            id={`entry-qty-${entry.id}`}
                            aria-label={`Entry ${idx + 1} ${
                              activeMarket === 'ihsg' ? 'lots' : 'units'
                            }`}
                            type="number"
                            min="0"
                            step={activeMarket === 'ihsg' ? '1' : 'any'}
                            value={entry.quantityInput}
                            onChange={(e) =>
                              handleEntryChange(entry.id, { quantityInput: e.target.value })
                            }
                            placeholder={activeMarket === 'ihsg' ? 'e.g. 10' : 'e.g. 0.25'}
                            className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-surface text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
                          />
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor={`entry-budget-${entry.id}`}
                            className="block text-[11px] font-medium text-ink-secondary mb-1"
                          >
                            Allocation Budget ({activeMarket === 'ihsg' ? 'IDR' : 'USD'})
                          </label>
                          <input
                            id={`entry-budget-${entry.id}`}
                            aria-label={`Entry ${idx + 1} budget`}
                            type="number"
                            min="0"
                            step="any"
                            value={entry.budgetInput}
                            onChange={(e) =>
                              handleEntryChange(entry.id, { budgetInput: e.target.value })
                            }
                            placeholder={activeMarket === 'ihsg' ? 'e.g. 10000000' : 'e.g. 1500'}
                            className="w-full px-3 py-2 text-xs rounded-md border border-border-default bg-surface text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-primary/20 focus:border-accent-primary tabular-nums min-h-[44px]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Live Row Computed Footer */}
                    {resolved?.isValid ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary pt-1 tabular-nums">
                        <div>
                          {activeMarket === 'ihsg' ? (
                            <span>
                              {entry.inputMode === 'budget' ? 'Buys ' : ''}
                              <strong className="text-ink">
                                {resolved.lots.toLocaleString('id-ID')} lot
                              </strong>{' '}
                              ({formatUnits(resolved.units, 'ihsg')} shares)
                            </span>
                          ) : (
                            <span>
                              {entry.inputMode === 'budget' ? 'Gets ' : 'Units: '}
                              <strong className="text-ink">
                                {formatUnits(resolved.units, 'usd', draft.assetClass)}{' '}
                                {draft.ticker || 'units'}
                              </strong>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            Cost: <strong className="text-ink">{formatMoney(resolved.netCost)}</strong>
                          </span>
                          {draft.includeFees && resolved.buyFee > 0 && (
                            <span className="text-ink-muted">
                              (Fee: {formatMoney(resolved.buyFee)})
                            </span>
                          )}
                          {activeMarket === 'ihsg' &&
                            entry.inputMode === 'budget' &&
                            resolved.unspentBudget > 0 && (
                              <span className="text-status-info font-medium">
                                · Unspent: {formatIdr(resolved.unspentBudget)}
                              </span>
                            )}
                          {activeMarket === 'usd' && showIdrPreview && validUsdIdrRate > 0 && (
                            <span className="text-ink-muted">
                              ≈ {formatIdr(resolved.netCost * validUsdIdrRate)}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      ihsgBudgetTooLow && (
                        <div className="text-[11px] text-status-warning font-medium pt-1">
                          Budget is below the minimum 1 lot cost (
                          {formatIdr(
                            priceNum *
                              IHSG_SHARES_PER_LOT *
                              (1 + (draft.includeFees ? parsedBuyFeePct / 100 : 0))
                          )}
                          ).
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Target Average Goal-Seek Card */}
          <TargetAvgGoalSeekCard
            key={`${activeMarket}-${draft.activePositionId ?? 'draft'}`}
            market={activeMarket}
            assetClass={activeMarket === 'usd' ? draft.assetClass : undefined}
            ticker={draft.ticker}
            summary={summary}
            includeFees={draft.includeFees}
            buyFeePct={parsedBuyFeePct}
            currentPriceInput={draft.currentPriceInput}
            showIdrPreview={showIdrPreview}
            usdIdrRate={validUsdIdrRate}
            onApplyTranche={handleApplyGoalSeekTranche}
          />
        </div>

        {/* Right / Save & Saved Positions Column */}
        <div className="xl:col-span-4 space-y-4">
          {/* Save / Reset Controls */}
          <section className="ios-inset-grouped bg-surface shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-ink">
                {draft.activePositionId
                  ? `Editing ${draft.ticker || 'Position'}`
                  : 'Save Position Snapshot'}
              </div>
              <button
                type="button"
                onClick={handleResetForm}
                className="inline-flex items-center space-x-1 text-xs text-ink-secondary hover:text-ink font-medium min-h-[32px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{draft.activePositionId ? 'New Blank' : 'Reset'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleSavePosition(false)}
                className="ios-btn ios-btn-primary rounded-md text-xs font-semibold flex-1 min-h-[44px]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {draft.activePositionId ? 'Update Position' : 'Save Position'}
                </span>
              </button>

              {draft.activePositionId && (
                <button
                  type="button"
                  onClick={() => handleSavePosition(true)}
                  className="ios-btn ios-btn-secondary rounded-md text-xs font-semibold min-h-[44px] px-3"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save as New</span>
                </button>
              )}
            </div>

            {saveFeedback && (
              <div
                role={saveFeedback.type === 'error' ? 'alert' : 'status'}
                className={`p-2.5 rounded-md text-xs flex items-center space-x-2 border ${
                  saveFeedback.type === 'success'
                    ? 'bg-status-success/10 border-status-success/30 text-status-success'
                    : 'bg-status-danger/10 border-status-danger/30 text-status-danger'
                }`}
              >
                {saveFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <span>{saveFeedback.text}</span>
              </div>
            )}
          </section>

          {/* Saved Positions Panel */}
          <SavedPositionsPanel
            positions={savedPositions}
            activePositionId={draft.activePositionId}
            showIdrPreview={showIdrPreview}
            usdIdrRate={validUsdIdrRate}
            onLoadPosition={handleLoadPosition}
            onDeletePosition={handleDeletePosition}
          />
        </div>
      </div>
    </div>
  );
};
