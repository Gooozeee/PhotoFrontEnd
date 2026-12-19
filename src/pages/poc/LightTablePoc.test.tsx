import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LightTablePoc from './LightTablePoc';
import { getStaticSeries } from './useArchiveSeries';

const archiveState = vi.hoisted(() => ({
  series: [] as import('./useArchiveSeries').ArchiveSeries[],
  loading: false,
  error: null as string | null,
  empty: false,
  retry: vi.fn(),
}));

vi.mock('./useArchiveSeries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./useArchiveSeries')>();
  return {
    ...actual,
    useArchiveSeries: () => archiveState,
  };
});

vi.mock('../../hooks/useDiscovery', () => ({
  useHighlights: () => ({ photos: [], loading: false, error: null }),
}));

const SERIES = getStaticSeries();

function renderPoc() {
  return render(
    <MemoryRouter>
      <LightTablePoc />
    </MemoryRouter>,
  );
}

describe('LightTablePoc', () => {
  beforeEach(() => {
    archiveState.series = SERIES;
    archiveState.loading = false;
    archiveState.error = null;
    archiveState.empty = false;
    archiveState.retry.mockClear();
  });

  it('shows a connecting screen while the archive loads', () => {
    archiveState.series = [];
    archiveState.loading = true;
    renderPoc();

    expect(screen.getByRole('heading', { name: 'Connecting to the archive.' })).toBeInTheDocument();
  });

  it('shows a retry screen when the archive fails', () => {
    archiveState.series = [];
    archiveState.error = 'Could not reach the archive.';
    renderPoc();

    expect(
      screen.getByRole('heading', { name: 'Could not reach the archive.' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(archiveState.retry).toHaveBeenCalled();
  });

  it('shows an empty-archive message instead of a connection error', () => {
    archiveState.series = [];
    archiveState.empty = true;
    renderPoc();

    expect(screen.getByRole('heading', { name: 'No published albums yet.' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Could not reach the archive.' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('renders the hero, light table and every series', async () => {
    renderPoc();

    expect(await screen.findByRole('heading', { name: /Michal\s*Guzy/i })).toBeInTheDocument();
    expect(screen.getByText('Selected work')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Open .* series/ })).toHaveLength(
      SERIES.length * 2,
    );
    expect(screen.getByRole('link', { name: /Landscapes/ })).toHaveAttribute(
      'href',
      '/singleAlbum?album=Landscapes',
    );
  });

  it('does not repeat an image within a series or across covers', () => {
    for (const series of SERIES) {
      expect(new Set(series.images).size).toBe(series.images.length);
    }

    expect(new Set(SERIES.map((series) => series.cover)).size).toBe(SERIES.length);
  });

  it('opens a series and navigates it with the keyboard', async () => {
    const series = SERIES[0];
    renderPoc();

    fireEvent.click(screen.getAllByRole('button', { name: `Open ${series.title} series` })[0]);

    expect(
      await screen.findByRole('dialog', { name: `${series.title} series` }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`01 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(
      await screen.findByText(`02 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 3000,
    });
  });

  it('closes a series from the close button', async () => {
    const series = SERIES[1];
    renderPoc();

    fireEvent.click(screen.getAllByRole('button', { name: `Open ${series.title} series` })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 3000,
    });
  });

  it('traps Tab inside the series dialog and returns focus to the trigger on close', async () => {
    const series = SERIES[0];
    renderPoc();

    const trigger = screen.getAllByRole('button', { name: `Open ${series.title} series` })[0];
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: `${series.title} series` });
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();

    const focusable = within(dialog).getAllByRole('button');
    const last = focusable[focusable.length - 1];

    last.focus();
    expect(fireEvent.keyDown(window, { key: 'Tab' })).toBe(false);
    expect(close).toHaveFocus();

    close.focus();
    expect(fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(last).toHaveFocus();

    fireEvent.click(close);
    // The dialog is still animating out, but it no longer owns focus or Tab.
    expect(trigger).toHaveFocus();
    expect(fireEvent.keyDown(window, { key: 'Tab' })).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 3000,
    });
    expect(trigger).toHaveFocus();
  });

  it('keeps the cream-side labels readable', () => {
    renderPoc();

    expect(screen.getByRole('link', { name: /All images/ })).toHaveClass('text-black/60');
    expect(screen.getByText('Hover a print')).toHaveClass('text-black/60');
    expect(screen.getByText('Full archive')).toHaveClass('text-black/60');
  });

  it('keeps the print metadata readable on cream', () => {
    const series = SERIES.find((item) => item.year && item.place);
    expect(series).toBeDefined();
    renderPoc();

    for (const node of screen.getAllByText(series!.year)) {
      expect(node).toHaveClass('text-black/60');
    }
    for (const node of screen.getAllByText(series!.place)) {
      expect(node).toHaveClass('text-black/60');
    }
  });

  it('speaks to touch on phones and to a pointer on desktop', () => {
    renderPoc();

    expect(screen.getByText('Tap a print to open the sequence.')).toHaveClass('md:hidden');
    expect(
      screen.getByText('Hover a print to pick it up. Click to open the sequence.'),
    ).toHaveClass('hidden', 'md:inline');
  });

  it('turns the page with a horizontal swipe on the viewer image', async () => {
    const series = SERIES[0];
    renderPoc();

    fireEvent.click(screen.getAllByRole('button', { name: `Open ${series.title} series` })[0]);
    await screen.findByRole('dialog', { name: `${series.title} series` });

    const first = screen.getByAltText(`${series.title}, frame 1`);
    // A short or vertical drag is a scroll, not a page turn.
    fireEvent.touchStart(first, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(first, { changedTouches: [{ clientX: 180, clientY: 400 }] });
    expect(
      screen.getByText(`01 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();

    fireEvent.touchStart(first, { touches: [{ clientX: 220, clientY: 100 }] });
    fireEvent.touchEnd(first, {
      touches: [{ clientX: 160, clientY: 100 }],
      changedTouches: [{ clientX: 120, clientY: 110 }],
    });
    expect(
      screen.getByText(`01 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();

    fireEvent.touchStart(first, { touches: [{ clientX: 220, clientY: 100 }] });
    fireEvent.touchEnd(first, { changedTouches: [{ clientX: 120, clientY: 110 }] });
    expect(
      await screen.findByText(`02 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();

    const second = screen.getByAltText(`${series.title}, frame 2`);
    fireEvent.touchStart(second, { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchEnd(second, { changedTouches: [{ clientX: 220, clientY: 100 }] });
    expect(
      await screen.findByText(`01 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();
  });

  it('leaves the year out of the viewer when a series has none', async () => {
    const [first] = SERIES;
    archiveState.series = [{ ...first, id: 'undated', title: 'Undated', year: '', place: '' }];
    renderPoc();

    fireEvent.click(screen.getAllByRole('button', { name: 'Open Undated series' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Undated series' });

    expect(
      within(dialog).getByText(`01 / ${String(first.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/^\d{4}$/)).not.toBeInTheDocument();
    expect(screen.getByAltText('Undated, frame 1')).toBeInTheDocument();
  });

  it('opens a series from the mobile list and jumps to a frame', async () => {
    const series = SERIES[1];
    renderPoc();

    // The mobile list is rendered after the desktop light table.
    fireEvent.click(screen.getAllByRole('button', { name: `Open ${series.title} series` })[1]);

    expect(
      await screen.findByRole('dialog', { name: `${series.title} series` }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to frame 1' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go to frame 3' }));

    expect(
      await screen.findByText(`03 / ${String(series.images.length).padStart(2, '0')}`),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to frame 3' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Go to frame 1' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('renders the static hero and light table', () => {
    renderPoc();

    expect(screen.getByAltText('Pai Canyon after rain, Thailand')).toBeInTheDocument();
    expect(screen.getByTestId('light-table')).toBeInTheDocument();
  });
});
