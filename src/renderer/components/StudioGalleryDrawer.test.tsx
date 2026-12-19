// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BoothGalleryItem } from '../booth/booth-types';
import { StudioGalleryDrawer, type StudioGalleryDrawerProps } from './StudioGalleryDrawer';

const sampleItems: BoothGalleryItem[] = [
  { id: 'out-1', sessionId: 'sess-1', createdAt: '2026-12-04T19:30:00Z', url: 'data:image/jpeg;base64,first' },
  { id: 'out-2', sessionId: 'sess-2', createdAt: '2026-12-04T19:35:00Z', url: 'data:image/jpeg;base64,second' },
];

function makeProps(overrides: Partial<StudioGalleryDrawerProps> = {}): StudioGalleryDrawerProps {
  return {
    open: true,
    eventName: 'Solid Café',
    items: sampleItems,
    busy: false,
    maxCopies: 3,
    canPrint: true,
    onClose: vi.fn(),
    onRefresh: vi.fn(),
    onPrint: vi.fn(),
    ...overrides,
  };
}

describe('StudioGalleryDrawer', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<StudioGalleryDrawer {...makeProps({ open: false })} />);
    expect(container.firstChild).toBeNull();
  });

  it('lists items with event header, count, refresh and close controls when open', () => {
    const onRefresh = vi.fn();
    const onClose = vi.fn();
    render(<StudioGalleryDrawer {...makeProps({ onRefresh, onClose })} />);

    expect(screen.getByRole('dialog', { name: 'Session gallery' })).toBeDefined();
    expect(screen.getByText('Solid Café')).toBeDefined();
    expect(screen.getByText('2 photos')).toBeDefined();
    expect(screen.getAllByRole('button', { name: /Photo from/ })).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets the operator select an item, step copies up to maxCopies, and print', () => {
    const onPrint = vi.fn();
    render(<StudioGalleryDrawer {...makeProps({ maxCopies: 3, onPrint })} />);

    const thumbs = screen.getAllByRole('button', { name: /Photo from/ });
    fireEvent.click(thumbs[1]!);

    expect(screen.getByText('1 copy')).toBeDefined();
    const dec = screen.getByRole('button', { name: 'Decrease copies' }) as HTMLButtonElement;
    const inc = screen.getByRole('button', { name: 'Increase copies' }) as HTMLButtonElement;
    expect(dec.disabled).toBe(true);

    fireEvent.click(inc);
    expect(screen.getByText('2 copies')).toBeDefined();
    fireEvent.click(inc);
    expect(screen.getByText('3 copies')).toBeDefined();
    expect(inc.disabled).toBe(true);

    // Extra click beyond maxCopies stays clamped at 3.
    fireEvent.click(inc);
    expect(screen.getByText('3 copies')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(onPrint).toHaveBeenCalledWith('sess-2', 3);

    // Selecting another item resets the copy stepper back to 1.
    fireEvent.click(thumbs[0]!);
    expect(screen.getByText('1 copy')).toBeDefined();
  });

  it('disables printing when canPrint is false and requires confirmation to delete', () => {
    const onDelete = vi.fn();
    render(<StudioGalleryDrawer {...makeProps({ canPrint: false, onDelete })} />);

    fireEvent.click(screen.getAllByRole('button', { name: /Photo from/ })[0]!);
    expect((screen.getByRole('button', { name: 'Print' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(onDelete).toHaveBeenCalledWith('sess-1');
  });
});
