import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminShell } from './AdminShell';

const signOutAdminMock = vi.fn();

vi.mock('../../lib/supabase', () => ({
  signOutAdmin: () => signOutAdminMock(),
}));

describe('AdminShell', () => {
  beforeEach(() => {
    signOutAdminMock.mockReset();
    signOutAdminMock.mockResolvedValue(undefined);
  });

  it('renders stats and navigation', () => {
    render(
      <MemoryRouter>
        <AdminShell title="Albums" active="albums" stats={{ albums: 2, photos: 10, published: 1 }}>
          <div>content</div>
        </AdminShell>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Albums' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/admin/library');
    expect(screen.getByRole('link', { name: 'Upload' })).toHaveAttribute('href', '/admin/upload');
    expect(screen.getByRole('link', { name: 'Albums' })).toHaveAttribute('href', '/admin/albums');
    expect(screen.getByRole('link', { name: 'Photos' })).toHaveAttribute('href', '/admin/photos');
    expect(screen.getByRole('link', { name: 'AI Metadata' })).toHaveAttribute(
      'href',
      '/admin/metadata',
    );
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('renders a banner above the stats when one is given', () => {
    render(
      <MemoryRouter>
        <AdminShell
          title="Photos"
          active="photos"
          stats={{ albums: 2, photos: 10, published: 1 }}
          banner={<div>Post-upload review</div>}
        >
          <div>content</div>
        </AdminShell>
      </MemoryRouter>,
    );

    const banner = screen.getByText('Post-upload review');
    const stats = screen.getByText('Published').closest('section');
    expect(banner).toBeInTheDocument();
    expect(stats).not.toBeNull();
    // DOCUMENT_POSITION_FOLLOWING: the banner is before the stats in reading order.
    expect(banner.compareDocumentPosition(stats as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('signs out from the admin shell', async () => {
    const user = userEvent.setup();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });

    render(
      <MemoryRouter>
        <AdminShell title="Albums" active="albums" stats={{ albums: 2, photos: 10, published: 1 }}>
          <div>content</div>
        </AdminShell>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(signOutAdminMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('/admin');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });
});
