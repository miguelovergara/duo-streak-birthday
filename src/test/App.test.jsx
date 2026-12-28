import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import i18n from '../i18n.js';

// Mock @vercel/analytics to avoid ESM issues in test environment
vi.mock('@vercel/analytics/react', () => ({ Analytics: () => null }));

// Mock window.open used by Google Calendar handler
const openMock = vi.fn();
vi.stubGlobal('open', openMock);

// Mock URL.createObjectURL used by ICS download
vi.stubGlobal('URL', {
  createObjectURL: vi.fn(() => 'blob:mock'),
  revokeObjectURL: vi.fn(),
});

beforeEach(() => {
  localStorage.clear();
  openMock.mockClear();
});

// ---------------------------------------------------------------------------
// Page element presence
// ---------------------------------------------------------------------------

describe('Page elements', () => {
  it('renders the app header with a title', () => {
    render(<App />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /duolingo streak birthdays/i })).toBeInTheDocument();
  });

  it('renders the streak input field', () => {
    render(<App />);
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('renders the language selector button', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /languages/i })).toBeInTheDocument();
  });

  it('renders the informational text when no streak is entered', () => {
    render(<App />);
    expect(screen.getByText(/what is a duolingo streak/i)).toBeInTheDocument();
  });

  it('renders the footer when no streak is entered', () => {
    render(<App />);
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /@miguelovergara/i })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

describe('Streak input validation', () => {
  it('accepts a valid positive integer', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByRole('textbox');
    await user.clear(input);
    await user.type(input, '100');
    expect(input).toHaveValue('100');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an error for non-numeric input', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'abc');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('shows an error for decimal input', () => {
    render(<App />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '10.5' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('accepts zero and shows no error', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByRole('textbox');
    await user.clear(input);
    await user.type(input, '0');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears the error when valid input is entered', () => {
    render(<App />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    // Entering a valid number clears the error
    fireEvent.change(input, { target: { value: '5' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Milestone generation
// ---------------------------------------------------------------------------

describe('Milestone generation', () => {
  it('shows the timeline heading after a valid streak is entered', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '10');
    expect(await screen.findByText(/your timeline/i)).toBeInTheDocument();
  });

  it('renders milestone cards for a short streak (e.g. 10 days)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '10');
    const cards = await screen.findAllByRole('listitem');
    expect(cards.length).toBeGreaterThan(0);
  });

  it('caps results at 15 milestones', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '1');
    const cards = await screen.findAllByRole('listitem');
    expect(cards.length).toBeLessThanOrEqual(15);
  });

  it('milestone targets are greater than the current streak', async () => {
    const user = userEvent.setup();
    render(<App />);
    const streak = 50;
    await user.type(screen.getByRole('textbox'), String(streak));
    const cards = await screen.findAllByRole('listitem');
    cards.forEach(card => {
      const dayNumbers = within(card).queryAllByText(/^\d+$/);
      // The first prominent number in a card should be the target (> streak)
      if (dayNumbers.length > 0) {
        const target = Number(dayNumbers[0].textContent);
        if (!isNaN(target) && target > 0) {
          expect(target).toBeGreaterThan(streak);
        }
      }
    });
  });

  it('hides milestone list and shows info text when input is cleared', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByRole('textbox');
    await user.type(input, '50');
    await screen.findAllByRole('listitem');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.queryByText(/your timeline/i)).not.toBeInTheDocument();
    expect(screen.getByText(/what is a duolingo streak/i)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// LocalStorage persistence
// ---------------------------------------------------------------------------

describe('LocalStorage persistence', () => {
  it('saves streak to localStorage on blur', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByRole('textbox');
    await user.type(input, '75');
    fireEvent.blur(input);
    const saved = JSON.parse(localStorage.getItem('duo-streak-data'));
    expect(saved).not.toBeNull();
    expect(saved.streak).toBe(75);
  });

  it('restores streak from localStorage on mount', () => {
    const data = { streak: 200, timestamp: new Date().toISOString() };
    localStorage.setItem('duo-streak-data', JSON.stringify(data));
    render(<App />);
    expect(screen.getByRole('textbox')).toHaveValue('200');
  });

  it('auto-increments streak based on days elapsed since last save', () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 3);
    const data = { streak: 100, timestamp: pastDate.toISOString() };
    localStorage.setItem('duo-streak-data', JSON.stringify(data));
    render(<App />);
    expect(screen.getByRole('textbox')).toHaveValue('103');
  });
});

// ---------------------------------------------------------------------------
// Language switcher
// ---------------------------------------------------------------------------

describe('Language switcher', () => {
  it('opens the language dropdown when the button is clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /languages/i }));
    expect(screen.getByText('Español')).toBeInTheDocument();
    expect(screen.getByText('Português')).toBeInTheDocument();
  });

  it('changes the UI language when a language is selected', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /languages/i }));
    await user.click(screen.getByText('Español'));
    expect(await screen.findByText(/¿Cuál es tu racha actual?/i)).toBeInTheDocument();
  });

  it('closes the language dropdown after selection', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /languages/i }));
    await user.click(screen.getByText('Français'));
    expect(screen.queryByText('Español')).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Calendar dropdown
// ---------------------------------------------------------------------------

describe('Calendar dropdown', () => {
  it('opens the calendar dropdown when a milestone card is clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '50');
    const cards = await screen.findAllByRole('listitem');
    await user.click(cards[0]);
    expect(await screen.findByText('Google Calendar')).toBeInTheDocument();
  });

  it('calls window.open when Google Calendar is clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '50');
    const cards = await screen.findAllByRole('listitem');
    await user.click(cards[0]);
    await user.click(await screen.findByText('Google Calendar'));
    expect(openMock).toHaveBeenCalledOnce();
    expect(openMock.mock.calls[0][0]).toMatch(/google\.com\/calendar/);
  });
});

// ---------------------------------------------------------------------------
// Support (donation) button
// ---------------------------------------------------------------------------

describe('Support button', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('is hidden when no donation link is configured', () => {
    vi.stubEnv('VITE_DONATION_URL', '');
    render(<App />);
    expect(screen.queryByRole('link', { name: /buy me a coffee/i })).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('links to the configured donation page, also with a streak entered', async () => {
    vi.stubEnv('VITE_DONATION_URL', 'https://example.com/donate');
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox'), '100');
    expect(screen.getByRole('link', { name: /buy me a coffee/i })).toHaveAttribute('href', 'https://example.com/donate');
    vi.unstubAllEnvs();
  });
});
