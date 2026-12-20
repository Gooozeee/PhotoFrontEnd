import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ContextMenu from './ContextMenu';

describe('ContextMenu', () => {
  it('renders menu items and invokes their onClick', () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    render(
      <ContextMenu
        x={100}
        y={80}
        onClose={onClose}
        items={[{ label: 'Open' }, { label: 'Delete', danger: true, onClick }]}
      />,
    );

    expect(screen.getByRole('menuitem', { name: 'Open' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not fire onClick for disabled items', () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    render(
      <ContextMenu
        x={0}
        y={0}
        onClose={onClose}
        items={[{ label: 'Move', disabled: true, onClick }]}
      />,
    );

    fireEvent.click(screen.getByRole('menuitem', { name: 'Move' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<ContextMenu x={0} y={0} onClose={onClose} items={[{ label: 'Open' }]} />);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on outside pointerdown', () => {
    const onClose = vi.fn();
    const { container } = render(
      <div>
        <div data-testid="outside" />
        <ContextMenu x={0} y={0} onClose={onClose} items={[{ label: 'Open' }]} />
      </div>,
    );

    fireEvent.pointerDown(screen.getByTestId('outside'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(container).toBeTruthy();
  });

  it('does not close on a click inside the menu', () => {
    const onClose = vi.fn();
    render(<ContextMenu x={0} y={0} onClose={onClose} items={[{ label: 'Open' }]} />);

    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Open' }));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the menu open while its own list scrolls, and closes on page scroll', () => {
    const onClose = vi.fn();
    render(
      <ContextMenu
        x={0}
        y={0}
        onClose={onClose}
        items={Array.from({ length: 20 }, (_, index) => ({ label: `Folder ${index}` }))}
      />,
    );

    fireEvent.scroll(screen.getByRole('menu'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.scroll(window);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('re-clamps when the content grows without changing the item count', () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValueOnce({ width: 180, height: 160 } as DOMRect)
      .mockReturnValueOnce({ width: 360, height: 380 } as DOMRect);

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 400 });

    try {
      const onClose = vi.fn();
      const shortItems = ['Open', 'Edit', 'Move', 'Cover', 'Delete'].map((label) => ({ label }));
      const longItems = [
        { label: 'Open' },
        { label: 'Edit metadata' },
        { label: 'Move 2 photos to folder…' },
        { label: 'Set as cover' },
        { label: 'Delete' },
      ];
      const { rerender } = render(
        <ContextMenu x={380} y={380} onClose={onClose} items={shortItems} />,
      );
      const menu = screen.getByRole('menu');

      expect(menu).toHaveStyle({ left: '212px', top: '232px' });

      rerender(<ContextMenu x={380} y={380} onClose={onClose} items={longItems} />);

      expect(menu).toHaveStyle({ left: '32px', top: '12px' });
    } finally {
      rectSpy.mockRestore();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalHeight });
    }
  });

  it('portals the menu out of a spaced container so it inherits no offset', () => {
    render(
      <div className="space-y-6">
        <div>toolbar</div>
        <ContextMenu x={10} y={20} onClose={() => {}} items={[{ label: 'Open' }]} />
      </div>,
    );

    const menu = screen.getByRole('menu');
    expect(menu.parentElement).toBe(document.body);
    expect(menu).toHaveStyle({ left: '10px', top: '20px' });
  });

  it('removes its listeners on unmount', () => {
    const onClose = vi.fn();
    const { unmount } = render(
      <ContextMenu x={0} y={0} onClose={onClose} items={[{ label: 'Open' }]} />,
    );

    unmount();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerDown(document.body);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('focuses the first item, roves with the keyboard and restores focus on close', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'trigger';
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <ContextMenu
        x={0}
        y={0}
        onClose={() => {}}
        items={[{ label: 'Open' }, { label: 'Delete' }]}
      />,
    );

    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Home' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(window, { key: 'End' });
    expect(items[1]).toHaveFocus();

    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it('does not restore focus after an outside pointer down', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();

    const { unmount } = render(
      <ContextMenu x={0} y={0} onClose={onClose} items={[{ label: 'Open' }]} />,
    );

    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();

    expect(trigger).not.toHaveFocus();
    trigger.remove();
  });
});
