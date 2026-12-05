import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ReviewProgressBar from './ReviewProgressBar';

describe('ReviewProgressBar', () => {
  it('shows the batch progress and calls its actions', () => {
    const onContinue = vi.fn();
    const onFinish = vi.fn();

    render(
      <ReviewProgressBar
        reviewedCount={2}
        total={5}
        saving={false}
        onContinue={onContinue}
        onFinish={onFinish}
      />,
    );

    expect(screen.getByText('2 of 5 photos reviewed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish review' }));

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('uses the singular label for a single photo', () => {
    render(
      <ReviewProgressBar
        reviewedCount={0}
        total={1}
        saving={false}
        onContinue={vi.fn()}
        onFinish={vi.fn()}
      />,
    );

    expect(screen.getByText('0 of 1 photo reviewed')).toBeInTheDocument();
  });

  it('tells the user to finish once every photo is reviewed', () => {
    render(
      <ReviewProgressBar
        reviewedCount={2}
        total={2}
        saving={false}
        onContinue={vi.fn()}
        onFinish={vi.fn()}
      />,
    );

    expect(
      screen.getByText('Every photo in this batch has a review. Finish to close the batch.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue review' })).not.toBeInTheDocument();
  });

  it('disables its actions while a batch is saving', () => {
    render(
      <ReviewProgressBar
        reviewedCount={1}
        total={3}
        saving
        onContinue={vi.fn()}
        onFinish={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Continue review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Finish review' })).toBeDisabled();
  });
});
