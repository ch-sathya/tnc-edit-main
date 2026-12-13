import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ProfileVisibility } from '../ProfileVisibility';

const db = vi.hoisted(() => ({
  update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(), single: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => db } }));

it('confirms an owner-scoped change before switching to private', async () => {
  db.single.mockResolvedValueOnce({ data: { is_public: false } });
  render(<ProfileVisibility userId="owner" initial />);
  const toggle = screen.getByRole('switch', { name: 'Public profile' });
  fireEvent.click(toggle);
  expect(await screen.findByText('Your profile is private.')).toBeInTheDocument();
  expect(db.eq).toHaveBeenCalledWith('user_id', 'owner');
  expect(db.update).toHaveBeenCalledWith({ is_public: false });
  expect(toggle).not.toBeChecked();
});

it('keeps the last confirmed state when the write returns no row', async () => {
  db.single.mockResolvedValueOnce({ data: null });
  render(<ProfileVisibility userId="owner" initial={false} />);
  const toggle = screen.getByRole('switch');
  fireEvent.click(toggle);
  expect(await screen.findByText(/Could not confirm/)).toBeInTheDocument();
  expect(toggle).not.toBeChecked();
});
