import type { Socket } from 'socket.io';

export class SocketAdmissionGate {
  private readonly admitted = new WeakSet<Socket>();
  private readonly pending = new WeakMap<Socket, Promise<boolean>>();

  begin(socket: Socket, task: Promise<boolean>): Promise<boolean> {
    const tracked = task.then(
      (ok) => {
        this.pending.delete(socket);
        if (ok && socket.connected) {
          this.admitted.add(socket);
          return true;
        }
        return false;
      },
      () => {
        this.pending.delete(socket);
        return false;
      },
    );
    this.pending.set(socket, tracked);
    return tracked;
  }

  async wait(socket: Socket): Promise<boolean> {
    if (this.admitted.has(socket)) {
      return true;
    }
    const inFlight = this.pending.get(socket);
    return inFlight === undefined ? false : inFlight;
  }

  clear(socket: Socket): void {
    this.admitted.delete(socket);
    this.pending.delete(socket);
  }
}
