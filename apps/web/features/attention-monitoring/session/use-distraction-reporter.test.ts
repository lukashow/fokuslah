// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/api-client', () => ({
  api: {
    POST: vi.fn(),
  },
}));

import { renderHook, act } from '@testing-library/react';
import { useDistractionReporter } from './use-distraction-reporter';

const { api } = await import('@/lib/api-client');
const mockPost = api.POST as ReturnType<typeof vi.fn>;

describe('useDistractionReporter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockPost.mockResolvedValue({ data: { accepted: 1 }, error: undefined });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends a violation start event to the API', async () => {
    const { result } = renderHook(() => useDistractionReporter('session-1', 'conn-1'));

    await act(async () => {
      result.current.reportStart('v-1', 'FACE_ABSENT', Date.now());
    });

    expect(mockPost).toHaveBeenCalledWith(
      '/focus-sessions/{id}/distractions',
      expect.objectContaining({
        params: { path: { id: 'session-1' } },
        body: expect.objectContaining({
          connectionId: 'conn-1',
          events: [
            expect.objectContaining({
              id: 'v-1',
              kind: 'VIOLATION',
              source: 'FACE_ABSENT',
            }),
          ],
        }),
      }),
    );
  });

  it('sends a violation end event with endReason', async () => {
    const { result } = renderHook(() => useDistractionReporter('session-1'));
    const startTime = Date.now();

    await act(async () => {
      result.current.reportStart('v-2', 'GAZE_OUT_OF_RANGE', startTime);
    });

    mockPost.mockClear();

    await act(async () => {
      result.current.reportEnd('v-2', startTime + 5000, 'RECOVERED');
    });

    expect(mockPost).toHaveBeenCalledWith(
      '/focus-sessions/{id}/distractions',
      expect.objectContaining({
        body: expect.objectContaining({
          events: [
            expect.objectContaining({
              id: 'v-2',
              endReason: 'RECOVERED',
            }),
          ],
        }),
      }),
    );
  });

  it('retries on failure with exponential backoff', async () => {
    mockPost.mockRejectedValueOnce(new Error('network'));

    const { result } = renderHook(() => useDistractionReporter('session-1'));

    await act(async () => {
      result.current.reportStart('v-3', 'HAND_IDLE', Date.now());
    });

    expect(mockPost).toHaveBeenCalledTimes(1);

    mockPost.mockResolvedValueOnce({ data: { accepted: 1 }, error: undefined });

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('flush sends all pending events', async () => {
    const { result } = renderHook(() => useDistractionReporter('session-1'));

    await act(async () => {
      result.current.reportStart('v-4', 'FACE_ABSENT', Date.now());
      result.current.reportStart('v-5', 'PHONE_IN_HAND', Date.now());
    });

    mockPost.mockClear();

    await act(async () => {
      result.current.flush();
    });

    expect(mockPost).toHaveBeenCalledWith(
      '/focus-sessions/{id}/distractions',
      expect.objectContaining({
        body: expect.objectContaining({
          events: expect.arrayContaining([
            expect.objectContaining({ id: 'v-4' }),
            expect.objectContaining({ id: 'v-5' }),
          ]),
        }),
      }),
    );
  });
});
