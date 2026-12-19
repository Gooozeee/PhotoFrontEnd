import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Footer from './Footer';

describe('Footer', () => {
  it('keeps the small print readable on the dark background', () => {
    render(<Footer />);

    expect(screen.getByText('Prints and commissions')).toHaveClass('text-white/50');
    const row = screen.getByText('De Goose Productions').parentElement;
    expect(row).toHaveClass('text-white/50');
  });
});
