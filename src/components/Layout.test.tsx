import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from './Layout';

const routerState = vi.hoisted(() => ({
  pathname: '/',
  key: 'default',
  navigationType: 'PUSH' as 'POP' | 'PUSH' | 'REPLACE',
}));

vi.mock('./NavBar', () => ({
  default: () => <nav>nav bar</nav>,
}));

vi.mock('react-router-dom', () => ({
  Outlet: () => <main>outlet content</main>,
  useLocation: () => ({ pathname: routerState.pathname, key: routerState.key }),
  useNavigationType: () => routerState.navigationType,
}));

beforeEach(() => {
  routerState.pathname = '/';
  routerState.navigationType = 'PUSH';
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Layout', () => {
  it('renders the nav bar and nested route outlet', () => {
    render(<Layout />);

    expect(screen.getByText('nav bar')).toBeInTheDocument();
    expect(screen.getByText('outlet content')).toBeInTheDocument();
  });

  it('starts a new page at the top, but leaves back/forward to the browser', () => {
    routerState.pathname = '/work';
    const { rerender } = render(<Layout />);

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);

    vi.mocked(window.scrollTo).mockClear();
    routerState.pathname = '/work/birds';
    routerState.navigationType = 'POP';
    rerender(<Layout />);

    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
