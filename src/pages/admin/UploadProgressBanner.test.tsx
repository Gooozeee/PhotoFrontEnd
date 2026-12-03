import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UploadProgressBanner } from './UploadProgressBanner';

describe('UploadProgressBanner', () => {
  it('shows batch and current-file progress', () => {
    render(
      <UploadProgressBanner
        total={4}
        completed={1}
        failed={1}
        currentFileName="sunset.jpg"
        currentPercent={42}
      />,
    );

    expect(screen.getByText('Upload in progress')).toBeInTheDocument();
    expect(screen.getByText('3 photos left · 1 of 4 done · 1 failure')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('sunset.jpg')).toBeInTheDocument();
    expect(screen.getByText('42% sent')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Batch upload progress' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Upload progress: 1 of 4 photos done, 1 failed.',
    );
  });

  it('shows a count instead of one file percentage while several upload', () => {
    render(
      <UploadProgressBanner
        total={5}
        completed={0}
        currentFileName="3 photos uploading"
        currentPercent={67}
        aggregate
      />,
    );

    expect(screen.getByText('3 photos uploading')).toBeInTheDocument();
    expect(screen.queryByText('67% sent')).not.toBeInTheDocument();
    expect(screen.queryByText(/Processing on the server/)).not.toBeInTheDocument();
  });

  it('shows overall progress during the first wave', () => {
    render(
      <UploadProgressBanner
        total={5}
        completed={0}
        currentFileName="3 photos uploading"
        aggregate
        overallPercent={30}
      />,
    );

    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Batch upload progress' })).toHaveAttribute(
      'aria-valuenow',
      '30',
    );
  });

  it('explains that a fully sent file is still processing on the server', () => {
    render(
      <UploadProgressBanner
        total={2}
        completed={1}
        currentFileName="large.jpg"
        currentPercent={100}
      />,
    );

    expect(screen.getByText('Upload sent. Processing on the server…')).toBeInTheDocument();
  });

  it('renders nothing when there is no batch', () => {
    const { container } = render(<UploadProgressBanner total={0} completed={0} />);

    expect(container).toBeEmptyDOMElement();
  });
});
