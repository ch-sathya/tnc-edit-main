import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import RequireSession from '../RequireSession';
import { safeRedirectPath } from '@/lib/safeRedirect';

const session = vi.hoisted(() => ({ loading: false, user: null as null | { id: string } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => session }));

function SignInDestination() {
  const { search } = useLocation();
  return <p>{safeRedirectPath(new URLSearchParams(search).get('redirect'))}</p>;
}

function openRoute() {
  return render(
    <MemoryRouter initialEntries={['/connections?tab=requests&source=menu#pending']}>
      <Routes>
        <Route element={<RequireSession />}>
          <Route path="/connections" element={<p>Private page</p>} />
        </Route>
        <Route path="/auth" element={<SignInDestination />} />
      </Routes>
    </MemoryRouter>
  );
}

it('waits for session restoration before showing private content', () => {
  Object.assign(session, { loading: true, user: null });
  openRoute();
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByText('Private page')).not.toBeInTheDocument();
});

it('keeps query and fragment through the sign-in round trip', async () => {
  Object.assign(session, { loading: false, user: null });
  openRoute();
  expect(await screen.findByText('/connections?tab=requests&source=menu#pending')).toBeInTheDocument();
  expect(screen.queryByText('Private page')).not.toBeInTheDocument();
});

it('allows a restored session to see the original page', () => {
  Object.assign(session, { loading: false, user: { id: 'test' } });
  openRoute();
  expect(screen.getByText('Private page')).toBeInTheDocument();
});
