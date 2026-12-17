import { TextDecoder, TextEncoder } from 'util';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';

const RESULT = {
  job: { title: 'Engineer', company: 'Acme' },
  resume: '# Ada Example',
  outreach: 'Hi, hello.',
  matches: [],
  gaps: ['Kubernetes'],
  keywords: [{ term: 'React', found: true }],
  score: 91,
  fit: 72,
  attempts: 2,
  feedback: '',
  unsupportedClaims: [],
};

function streamResponse(chunks) {
  const queue = chunks.map((c) => new TextEncoder().encode(c));
  return {
    ok: true,
    body: { getReader: () => ({ read: async () => (queue.length ? { done: false, value: queue.shift() } : { done: true }) }) },
  };
}

beforeEach(() => {
  localStorage.clear();
  global.TextDecoder = TextDecoder;
  global.fetch = jest.fn();
});

test('needs a resume and a job before it can run', () => {
  render(<App />);
  expect(screen.getByRole('button', { name: /tailor my resume/i })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /sample data/i }));
  expect(screen.getByRole('button', { name: /tailor my resume/i })).toBeEnabled();
});

test('streams a run and shows the result, even when an event is split across chunks', async () => {
  const message = `data: ${JSON.stringify({ type: 'result', data: RESULT })}\n\n`;
  global.fetch.mockResolvedValue(
    streamResponse([': ping\n\ndata: {"type":"log","text":"Found it"}\n\n', message.slice(0, 40), message.slice(40)]),
  );
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /sample data/i }));
  fireEvent.click(screen.getByRole('button', { name: /tailor my resume/i }));

  expect(await screen.findByRole('heading', { name: 'Engineer, Acme' })).toBeInTheDocument();
  expect(screen.getByText('Found it')).toBeInTheDocument();
  expect(screen.getByText('Best of 2 drafts')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Match analysis' }));
  expect(screen.getByText('Kubernetes')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('nexus.history'))).toHaveLength(1);
});

test('shows server errors and lets the visitor try again', async () => {
  global.fetch.mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: 'Demo limit reached.' }) });
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /sample data/i }));
  fireEvent.click(screen.getByRole('button', { name: /tailor my resume/i }));
  expect(await screen.findByText('Demo limit reached.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: /tailor my resume/i })).toBeEnabled());
});

test('shows the runs left, and blocks with a countdown when there are none', async () => {
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ limit: 6, remaining: 4, resetInMs: 300000, aiRetryInMs: 0 }) });
  const { unmount } = render(<App />);
  expect(await screen.findByText('4 of 6 runs left')).toBeInTheDocument();
  expect(screen.getByText('Resets to 6 in 5:00')).toBeInTheDocument();
  unmount();

  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ limit: 6, remaining: 0, resetInMs: 125000, aiRetryInMs: 0 }) });
  render(<App />);
  expect(await screen.findByText(/You have used all 6 runs\. Come back at/)).toBeInTheDocument();
  expect(screen.getByText('You can create your next resume in 2:05.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /sample data/i }));
  expect(screen.getByRole('button', { name: /tailor my resume/i })).toBeDisabled();
});

test('lets the visitor run again as soon as the timer ends', async () => {
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ limit: 6, remaining: 0, resetInMs: 1200, aiRetryInMs: 0 }) });
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /sample data/i }));
  await screen.findByText(/You have used all 6 runs/);
  await waitFor(() => expect(screen.getByRole('button', { name: /tailor my resume/i })).toBeEnabled(), { timeout: 4000 });
  expect(screen.getByText('6 of 6 runs left')).toBeInTheDocument();
});
