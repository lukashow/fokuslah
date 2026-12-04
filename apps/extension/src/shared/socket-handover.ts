/** Keep the current authenticated socket until the replacement handshake succeeds. */
export function createSocketHandover<T extends { disconnect(): void }>() {
  let active: { token: string; socket: T } | undefined;
  let pending: typeof active;
  return {
    current: () => active?.socket,
    matching: (token: string) =>
      pending?.token === token
        ? pending.socket
        : active?.token === token
          ? active.socket
          : undefined,
    stage(token: string, socket: T) {
      const oldPending = pending?.socket;
      pending = { token, socket };
      oldPending?.disconnect();
    },
    promote(socket: T) {
      if (active?.socket === socket) return true; // Ordinary reconnect.
      if (pending?.socket !== socket) return false;
      const previous = active?.socket;
      active = pending;
      pending = undefined;
      previous?.disconnect();
      return true;
    },
    abandon(socket: T) {
      if (pending?.socket !== socket) return;
      pending = undefined;
      socket.disconnect();
    },
    clear() {
      const current = active?.socket;
      const candidate = pending?.socket;
      active = pending = undefined;
      current?.disconnect();
      candidate?.disconnect();
    },
  };
}
