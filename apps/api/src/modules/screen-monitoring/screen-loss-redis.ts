import { Injectable } from '@nestjs/common';
import { ScreenBindingStore, type LossReceipt } from './screen-binding-store';
import { ScreenLossRecords, type SavedScreenLoss } from './screen-loss-recovery';

const saved = (loss: LossReceipt): SavedScreenLoss => ({ ...loss, at: new Date(loss.at) });

/** Same store and same receipt as the confirmed last-socket CAS. There is
 * no second journal or race between enqueuing a retry and invalidating a
 * generation. The retry survives API restarts while Redis retains its data;
 * complete loss of non-persistent Redis is an explicit release gate. */
@Injectable()
export class RedisScreenLossRecords extends ScreenLossRecords {
  constructor(private readonly store: ScreenBindingStore) {
    super();
  }
  async save(loss: SavedScreenLoss): Promise<SavedScreenLoss> {
    const receipt = await this.store.change(loss.userId, (s) => {
      const records = s.losses ?? (s.losses = []);
      const existing = records.find((r) => r.id === loss.id);
      if (existing) return existing;
      const row: LossReceipt = {
        id: loss.id,
        userId: loss.userId,
        connectionId: loss.connectionId,
        ...(loss.sessionId && { sessionId: loss.sessionId }),
        at: +loss.at,
      };
      records.push(row);
      return row;
    });
    return saved(receipt);
  }
  async pending(userId: string): Promise<boolean> {
    return Boolean((await this.store.read(userId)).losses?.length);
  }
  async forOwner(userId: string): Promise<SavedScreenLoss[]> {
    return ((await this.store.read(userId)).losses ?? []).map(saved).sort((a, b) => +a.at - +b.at);
  }
  async next(limit: number): Promise<SavedScreenLoss[]> {
    return (await this.store.losses(limit)).map(saved);
  }
  async done(loss: SavedScreenLoss): Promise<void> {
    await this.store.change(loss.userId, (s) => {
      s.losses = s.losses?.filter((r) => r.id !== loss.id);
      if (!s.losses?.length) delete s.losses;
    });
  }
}
