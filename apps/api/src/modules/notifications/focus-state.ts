import { Injectable } from '@nestjs/common';

export const NOTIFICATION_FOCUS_STATE = Symbol('NOTIFICATION_FOCUS_STATE');

/** Whether the user is inside a focus interval (BR-PRD-01), i.e. DND applies (NR-03). */
export interface NotificationFocusState {
  isInFocusInterval(userId: string): Promise<boolean>;
}

/** Sessions arrive in M2-03; until then nothing can put a user into DND. */
@Injectable()
export class NoActiveFocusState implements NotificationFocusState {
  async isInFocusInterval(): Promise<boolean> {
    return false;
  }
}
