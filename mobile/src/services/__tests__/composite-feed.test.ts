import { ApiError, api } from '../api';

const mockFetch = jest.fn();
globalThis.fetch = mockFetch as typeof fetch;

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('composite child feed client', () => {
  beforeEach(() => mockFetch.mockReset());

  it('forwards a bearer token and returns a healthy composite response', async () => {
    const payload = {
      childId: 'child-1', mode: 'ok', degraded: false,
      data: { nextPath: null, libraryStories: [], progress: null, partnerStories: [], recommendations: [] },
      sourceStatus: {
        baca: { degraded: false, endpoints: {} },
        partnerA: { degraded: false, httpStatus: 200 },
        partnerB: { degraded: false, httpStatus: 200 },
      },
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(200, payload));

    await expect(api.getCompositeChildFeed('child-1', 'ok', 'test-jwt')).resolves.toEqual(payload);

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/composite/child-feed?childId=child-1&mode=ok');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-jwt');
  });

  it('does not require or send a bearer token for unauthenticated fallback mode', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, { degraded: true }));

    await expect(api.getCompositeChildFeed('child-1', 'empty', null)).resolves.toEqual({ degraded: true });

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
  });

  it('surfaces integration-service HTTP errors as ApiError', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(400, { error: 'CHILD_ID_REQUIRED' }));

    await expect(api.getCompositeChildFeed('', 'ok')).rejects.toMatchObject({
      name: 'ApiError', status: 400, code: 'CHILD_ID_REQUIRED',
    });
  });

  it('turns a network outage into a retryable ApiError', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'));

    try {
      await api.getCompositeChildFeed('child-1', 'slow');
      throw new Error('expected request to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    }
  });
});
