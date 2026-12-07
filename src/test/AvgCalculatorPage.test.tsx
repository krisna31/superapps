import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { AvgCalculatorPage } from '@/pages/AvgCalculatorPage';
import * as marketPriceService from '@/services/marketPriceService';

const renderPage = (initialEntry = '/avg-calculator') =>
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AvgCalculatorPage />
      </MemoryRouter>
    </AuthProvider>
  );

describe('AvgCalculatorPage Component', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders IHSG tab by default and calculates multi-entry average down', () => {
    renderPage();

    expect(screen.getByText('Avg Calculator')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /IHSG Stocks/i })).toHaveAttribute('aria-selected', 'true');

    // Select BBCA quick pick and turn off broker fees for exact integer verification
    fireEvent.click(screen.getByRole('button', { name: 'BBCA' }));
    expect(screen.getByLabelText(/Stock Ticker/i)).toHaveValue('BBCA');

    const feeToggle = screen.getByLabelText(/Include Broker Fees/i);
    fireEvent.click(feeToggle);

    // Entry 1: 10 lots @ 10,000; Entry 2: 10 lots @ 8,000 => avg 9,000, 20 lots, Rp 18.000.000
    fireEvent.change(screen.getByLabelText('Entry 1 buy price'), { target: { value: '10000' } });
    fireEvent.change(screen.getByLabelText('Entry 1 lots'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Entry 2 buy price'), { target: { value: '8000' } });
    fireEvent.change(screen.getByLabelText('Entry 2 lots'), { target: { value: '10' } });

    expect(screen.getByTestId('summary-avg-price')).toHaveTextContent('Rp 9.000');
    expect(screen.getByTestId('summary-total-position')).toHaveTextContent('20 lot');
    expect(screen.getByTestId('summary-total-capital')).toHaveTextContent('Rp 18.000.000');
    expect(screen.getByTestId('summary-avg-shift')).toHaveTextContent('-10.00%');
  });

  it('supports IHSG Budget Rp mode with whole-lot flooring', () => {
    renderPage();

    // Disable fees for simple arithmetic
    fireEvent.click(screen.getByLabelText(/Include Broker Fees/i));

    const budgetButtons = screen.getAllByRole('button', { name: 'Budget Rp' });
    fireEvent.click(budgetButtons[0]);

    fireEvent.change(screen.getByLabelText('Entry 1 buy price'), { target: { value: '9000' } });
    fireEvent.change(screen.getByLabelText('Entry 1 budget'), { target: { value: '10000000' } });

    // floor(10,000,000 / 900,000) = 11 lots, Rp 9.900.000, unspent Rp 100.000
    expect(screen.getByTestId('summary-total-position')).toHaveTextContent('11 lot');
    expect(screen.getByTestId('summary-total-capital')).toHaveTextContent('Rp 9.900.000');
    expect(screen.getByTestId('summary-total-capital').parentElement?.parentElement).toHaveTextContent('Rp 100.000');
  });

  it('switches to USD Assets tab, selects SPY/QQQ/BTC, and computes fractional budget & IDR preview', () => {
    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: /USD Assets/i }));

    // Select BTC and enter USD budget
    fireEvent.click(screen.getByRole('button', { name: 'BTC' }));
    const budgetDollarButtons = screen.getAllByRole('button', { name: 'Budget $' });
    fireEvent.click(budgetDollarButtons[0]);

    fireEvent.change(screen.getByLabelText('Entry 1 buy price'), { target: { value: '80000' } });
    fireEvent.change(screen.getByLabelText('Entry 1 budget'), { target: { value: '4000' } });

    expect(screen.getByTestId('summary-total-position')).toHaveTextContent('0.05 BTC');
    expect(screen.getByTestId('summary-total-capital')).toHaveTextContent('$4,000.00');
    // Default USD/IDR 16,000 -> Rp 64.000.000
    expect(screen.getByTestId('summary-total-capital').parentElement?.parentElement).toHaveTextContent('Rp 64.000.000');

    // Switch to SPY quick preset -> switches Asset Type to US ETF/Stock
    fireEvent.click(screen.getByRole('button', { name: 'SPY' }));
    expect(screen.getByLabelText(/Asset Ticker/i)).toHaveValue('SPY');
    expect(screen.getByTestId('summary-total-position')).toHaveTextContent('0.05 SPY');
  });

  it('runs Target Average Goal-Seek and appends the calculated buy tranche', () => {
    renderPage('/avg-calculator?market=usd');

    fireEvent.change(screen.getByLabelText('Entry 1 buy price'), { target: { value: '90000' } });
    fireEvent.change(screen.getByLabelText('Entry 1 units'), { target: { value: '1' } });

    fireEvent.change(screen.getByLabelText(/Planned Buy Price/i), { target: { value: '60000' } });
    fireEvent.change(screen.getByLabelText(/Desired Target Average/i), { target: { value: '75000' } });

    const goalResult = screen.getByTestId('goal-seek-result');
    expect(goalResult).toHaveTextContent('1 BTC');
    expect(goalResult).toHaveTextContent('$60,000.00');

    fireEvent.click(screen.getByRole('button', { name: /Add Buy Tranche/i }));

    // Now holding 2 BTC @ $75,000 average
    expect(screen.getByTestId('summary-total-position')).toHaveTextContent('2 BTC');
    expect(screen.getByTestId('summary-avg-price')).toHaveTextContent('$75,000.00');
  });

  it('saves, displays portfolio summary, loads, updates, and deletes positions', async () => {
    renderPage();

    fireEvent.click(screen.getByLabelText(/Include Broker Fees/i));
    fireEvent.click(screen.getByRole('button', { name: 'BBRI' }));
    fireEvent.change(screen.getByLabelText('Entry 1 buy price'), { target: { value: '4500' } });
    fireEvent.change(screen.getByLabelText('Entry 1 lots'), { target: { value: '10' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Position/i }));

    await waitFor(() => {
      expect(screen.getByText(/Saved BBRI position/i)).toBeInTheDocument();
      expect(screen.getByTestId('portfolio-summary-strip')).toHaveTextContent('Rp 4.500.000');
    });

    // Reset form to blank, then reload BBRI
    fireEvent.click(screen.getByRole('button', { name: /New Blank/i }));
    expect(screen.getByLabelText(/Stock Ticker/i)).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Load BBRI' }));
    expect(screen.getByLabelText(/Stock Ticker/i)).toHaveValue('BBRI');
    expect(screen.getByTestId('summary-total-capital')).toHaveTextContent('Rp 4.500.000');

    // Update position with a second buy entry
    fireEvent.change(screen.getByLabelText('Entry 2 buy price'), { target: { value: '4100' } });
    fireEvent.change(screen.getByLabelText('Entry 2 lots'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Position/i }));

    await waitFor(() => {
      expect(screen.getByText(/Updated BBRI position/i)).toBeInTheDocument();
      expect(screen.getByTestId('portfolio-summary-strip')).toHaveTextContent('Rp 8.600.000');
    });

    // Delete BBRI
    fireEvent.click(screen.getByRole('button', { name: 'Delete BBRI' }));
    await waitFor(() => {
      expect(screen.getByText(/No saved positions yet/i)).toBeInTheDocument();
    });
  });

  it('fetches live Crypto spot price and USD/IDR FX rate with graceful error fallback', async () => {
    vi.spyOn(marketPriceService, 'fetchCryptoUsdPrice').mockResolvedValueOnce({
      price: 88250,
      symbol: 'BTC',
      source: 'Binance',
      fetchedAt: Date.now(),
    });
    vi.spyOn(marketPriceService, 'fetchUsdIdrRate').mockRejectedValueOnce(
      new Error('Could not fetch live USD/IDR rate. Enter the exchange rate manually.')
    );

    renderPage('/avg-calculator?market=usd');

    fireEvent.click(screen.getByRole('button', { name: /Fetch Live/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Current Market Price/i)).toHaveValue(88250);
      expect(screen.getByText(/Fetched BTC spot price/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Fetch USD\/IDR rate/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/enter the exchange rate manually/i);
    });
  });
});
