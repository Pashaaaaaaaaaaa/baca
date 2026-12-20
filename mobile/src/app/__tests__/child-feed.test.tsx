import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api, type ChildFeedMode, type CompositeChildFeed } from '../../services/api';
import ChildFeedScreen from '../child-feed';

jest.mock('expo-router', () => {
  return {
    router: { back: jest.fn() },
    useLocalSearchParams: () => ({ childId: 'child-test-01' }),
    useFocusEffect: (callback: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(callback, [callback]),
  };
});

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ token: 'test-token', loading: false }),
}));

jest.mock('../../services/api', () => ({
  ApiError: class ApiError extends Error {},
  api: { getCompositeChildFeed: jest.fn() },
}));

function makeFeed(mode: ChildFeedMode, degraded = false): CompositeChildFeed {
  const partnerError = mode === 'error' || mode === 'slow';
  return {
    childId: 'child-test-01',
    mode,
    degraded,
    data: {
      nextPath: {
        childId: 'child-test-01', level: 1, module: 'Huruf',
        lesson: 'Baca suku kata bersama', targetWords: ['buku'],
      },
      libraryStories: [],
      progress: null,
      partnerStories: mode === 'ok' ? [{ id: 'story-a', title: 'Cerita mock A', isMock: true }] : [],
      recommendations: mode === 'ok' ? [{ id: 'rec-b', title: 'Rekomendasi mock B', isMock: true }] : [],
    },
    sourceStatus: {
      baca: {
        degraded: false,
        endpoints: {
          nextPath: { degraded: false, httpStatus: 200 },
          library: { degraded: false, httpStatus: 200 },
          progress: { degraded: false, httpStatus: 200 },
        },
      },
      partnerA: { degraded: partnerError, httpStatus: partnerError ? 503 : 200, ...(partnerError ? { errorCode: 'UPSTREAM_HTTP_503' } : {}) },
      partnerB: { degraded: partnerError, httpStatus: partnerError ? 502 : 200, ...(partnerError ? { errorCode: 'UPSTREAM_HTTP_502' } : {}) },
    },
  };
}

const getFeed = jest.mocked(api.getCompositeChildFeed);

describe('child feed screen states', () => {
  beforeEach(() => getFeed.mockReset());

  it('shows a loading indicator while the composite call is pending', async () => {
    let finish!: (feed: CompositeChildFeed) => void;
    getFeed.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));

    await render(<ChildFeedScreen />);
    expect(screen.getByText('Menggabungkan materi belajar...')).toBeTruthy();
    expect(getFeed).toHaveBeenCalledWith('child-test-01', 'ok', 'test-token');

    finish(makeFeed('ok'));
    await screen.findByText('Baca suku kata bersama');
  });

  it('renders an explicit empty state for both partner groups', async () => {
    getFeed.mockImplementation((_childId, mode) => Promise.resolve(makeFeed(mode, false)));
    await render(<ChildFeedScreen />);
    await screen.findByText('Baca suku kata bersama');

    await fireEvent.press(screen.getByRole('button', { name: 'empty' }));

    await screen.findByText('Belum ada cerita dari Partner A untuk mode ini.');
    expect(screen.getByText('Belum ada rekomendasi dari Partner B untuk mode ini.')).toBeTruthy();
  });

  it('keeps available learning content visible and names degraded partner sources', async () => {
    getFeed.mockImplementation((_childId, mode) => Promise.resolve(makeFeed(mode, mode === 'error')));
    await render(<ChildFeedScreen />);
    await screen.findByText('Baca suku kata bersama');

    await fireEvent.press(screen.getByRole('button', { name: 'error' }));

    await screen.findByText(/Sumber terdegradasi: partnerA, partnerB/);
    expect(screen.getByText('Baca suku kata bersama')).toBeTruthy();
    expect(getFeed).toHaveBeenLastCalledWith('child-test-01', 'error', 'test-token');
  });

  it('sends slow mode through the demo selector', async () => {
    getFeed.mockImplementation((_childId, mode) => Promise.resolve(makeFeed(mode, mode === 'slow')));
    await render(<ChildFeedScreen />);
    await screen.findByText('Baca suku kata bersama');

    await fireEvent.press(screen.getByRole('button', { name: 'slow' }));

    await waitFor(() => expect(getFeed).toHaveBeenLastCalledWith('child-test-01', 'slow', 'test-token'));
    await screen.findByText(/Sumber terdegradasi: partnerA, partnerB/);
  });
  it('shows retry after a network failure and reloads on press', async () => {
    getFeed.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(makeFeed('ok'));
    await render(<ChildFeedScreen />);
    await screen.findByText('Feed gabungan belum dapat dimuat. Periksa koneksi lalu coba lagi.');

    await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi' }));

    await waitFor(() => expect(getFeed).toHaveBeenCalledTimes(2));
    await screen.findByText('Baca suku kata bersama');
  });
});
