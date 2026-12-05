import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import News from '../News';

vi.mock('@/components/NewsFeed', () => ({
  NewsFeed: ({ limit, showRefreshButton, category }: { limit: number; showRefreshButton: boolean; category: string }) => (
    <div data-testid="news-feed" data-category={category}>
      <span data-testid="news-limit">Limit: {limit}</span>
      <span data-testid="refresh-button-visible">{String(showRefreshButton)}</span>
      <article>Mock Article 1</article>
      <article>Mock Article 2</article>
    </div>
  ),
}));

vi.mock('@/components/Navigation', () => ({
  default: () => <nav aria-label="Page navigation"><a href="/">The Night Club</a></nav>,
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </BrowserRouter>
  );
};

describe('News Page', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the news page with its navigation and feed', () => {
    render(<News />, { wrapper: createWrapper() });
    expect(screen.getByText('Technology & AI News')).toBeInTheDocument();
    expect(screen.getByText('Latest stories from technology, software, and AI sources.')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Page navigation' })).toBeInTheDocument();
    expect(screen.getByTestId('news-feed')).toBeInTheDocument();
  });

  it('offers the supported news categories', () => {
    render(<News />, { wrapper: createWrapper() });
    expect(screen.getByRole('tab', { name: 'All news' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'AI industry' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Technology' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Software' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Development' })).toBeInTheDocument();
  });

  it('passes the page limit and refresh control to the feed', () => {
    render(<News />, { wrapper: createWrapper() });
    expect(screen.getByTestId('news-limit')).toHaveTextContent('Limit: 12');
    expect(screen.getByTestId('refresh-button-visible')).toHaveTextContent('true');
  });

  it('shows the articles returned by the feed', () => {
    render(<News />, { wrapper: createWrapper() });
    expect(screen.getByText('Mock Article 1')).toBeInTheDocument();
    expect(screen.getByText('Mock Article 2')).toBeInTheDocument();
  });
});