import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhotoUpload } from '../PhotoUpload';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  toast.mockClear();
});

it('waits for confirmation and clears the old browser copy', async () => {
  vi.stubGlobal('Image', function () { return Object.assign(document.createElement('img'), { decode: async () => undefined }); });
  localStorage.setItem('user-avatar', 'legacy');
  let finish!: () => void;
  const save = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(<PhotoUpload onAvatarChange={save} />);
  expect(localStorage.getItem('user-avatar')).toBeNull();
  const file = new File(['sample'], 'image.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText('Choose profile photo'), { target: { files: [file] } });
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(toast).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: 'Avatar updated' }));
});

it('rejects unsupported formats and reports failed removal', async () => {
  const save = vi.fn().mockRejectedValue(new Error('private details'));
  render(<PhotoUpload currentAvatar="/photo" onAvatarChange={save} />);
  const file = new File(['sample'], 'x.svg', { type: 'image/svg+xml' });
  fireEvent.change(screen.getByLabelText('Choose profile photo'), { target: { files: [file] } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Remove'));
  await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
  expect(toast).toHaveBeenLastCalledWith({ title: 'Could not save profile photo', variant: 'destructive' });
  expect(screen.getByText('Remove')).toBeEnabled();
});
