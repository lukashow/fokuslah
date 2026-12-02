import { afterEach, expect, it, vi } from 'vitest';
import {
  listenScreenStop,
  listenTargetChange,
  notifyScreenStop,
  notifyTargetChange,
} from './screen-consent';
afterEach(() => vi.unstubAllGlobals());
it('stops both the active tab and a peer without broadcasting an owner, tab, frame, or consent grant', () => {
  const sent: unknown[] = [];
  class Channel {
    static all: Channel[] = [];
    onmessage?: (e: Event) => void;
    constructor(private name: string) {
      Channel.all.push(this);
    }
    postMessage(value: unknown) {
      sent.push(value);
      for (const other of Channel.all)
        if (other !== this && other.name === this.name) other.onmessage?.(new Event('message'));
    }
    close() {
      Channel.all = Channel.all.filter((x) => x !== this);
    }
  }
  vi.stubGlobal('BroadcastChannel', Channel);
  const stop = vi.fn(),
    invalidate = vi.fn();
  const off = listenScreenStop(stop),
    offTargets = listenTargetChange(invalidate);
  notifyTargetChange();
  expect(invalidate).toHaveBeenCalledTimes(1);
  expect(stop).not.toHaveBeenCalled();
  notifyScreenStop();
  expect(stop).toHaveBeenCalledTimes(1);
  const peer = new Channel('fokuslah:stop-screen');
  peer.postMessage(null);
  peer.close();
  expect(stop).toHaveBeenCalledTimes(2);
  expect(sent).toEqual([null, null, null]);
  off();
  offTargets();
  expect(Channel.all).toHaveLength(0);
});
