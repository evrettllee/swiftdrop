import type { Page, WebSocketRoute } from '@playwright/test';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';

const NAMESPACE_CONNECTED_PREFIX = '40/couriers';
const EVENT_WITH_ACK = /^42\/couriers,(\d+)(\[.*\])$/s;
const ACK_WITH_ID = /^43\/couriers,(\d+)(\[.*\])$/s;

export type RealWsProxy = {
  getStats: () => {
    opened: number;
    closed: number;
    active: number;
    maxActive: number;
    namespaceConnects: number;
    ticketJoins: number;
    ticketJoinAcks: number;
    orderJoins: number;
    orderJoinAcks: number;
  };
  dropAndHold: () => Promise<void>;
  releaseHold: () => void;
};

export async function attachRealWsProxy(page: Page): Promise<RealWsProxy> {
  let opened = 0;
  let closed = 0;
  let active = 0;
  let maxActive = 0;
  let namespaceConnects = 0;
  let ticketJoins = 0;
  let ticketJoinAcks = 0;
  let orderJoins = 0;
  let orderJoinAcks = 0;
  let holding = false;
  let activeClient: WebSocketRoute | null = null;
  let activeServer: WebSocketRoute | null = null;
  const pendingClients: WebSocketRoute[] = [];
  const ticketAckIds = new Set<string>();
  const orderAckIds = new Set<string>();

  const wireClient = (client: WebSocketRoute) => {
    const server = client.connectToServer();
    opened += 1;
    active += 1;
    maxActive = Math.max(maxActive, active);
    activeClient = client;
    activeServer = server;
    let isClosed = false;

    const markClosed = () => {
      if (isClosed) return;
      isClosed = true;
      closed += 1;
      active = Math.max(0, active - 1);
      if (activeClient === client) activeClient = null;
      if (activeServer === server) activeServer = null;
    };

    client.onMessage((message) => {
      if (typeof message === 'string') {
        const match = EVENT_WITH_ACK.exec(message);
        if (match !== null) {
          const [event] = JSON.parse(match[2]) as [string, unknown];
          if (event === SOCKET_EVENTS.TICKET_JOIN) {
            ticketJoins += 1;
            ticketAckIds.add(match[1]);
          } else if (event === SOCKET_EVENTS.ORDER_JOIN) {
            orderJoins += 1;
            orderAckIds.add(match[1]);
          }
        }
      }
      server.send(message);
    });

    server.onMessage((message) => {
      if (typeof message === 'string') {
        if (message.startsWith(NAMESPACE_CONNECTED_PREFIX)) namespaceConnects += 1;
        const match = ACK_WITH_ID.exec(message);
        if (match !== null) {
          if (ticketAckIds.delete(match[1])) ticketJoinAcks += 1;
          if (orderAckIds.delete(match[1])) orderJoinAcks += 1;
        }
      }
      client.send(message);
    });

    client.onClose(() => {
      if (!isClosed) {
        markClosed();
        void server.close();
      }
    });
    server.onClose(() => {
      if (!isClosed) {
        markClosed();
        void client.close({ code: 1006, reason: 'upstream-closed' });
      }
    });
  };

  await page.routeWebSocket(`**${API_BASE_PATH}/socket.io/**`, (client) => {
    if (holding) {
      pendingClients.push(client);
      client.onClose(() => {
        const index = pendingClients.indexOf(client);
        if (index !== -1) pendingClients.splice(index, 1);
      });
      return;
    }
    wireClient(client);
  });

  return {
    getStats: () => ({
      opened,
      closed,
      active,
      maxActive,
      namespaceConnects,
      ticketJoins,
      ticketJoinAcks,
      orderJoins,
      orderJoinAcks,
    }),
    dropAndHold: async () => {
      holding = true;
      const clientToClose = activeClient;
      const serverToClose = activeServer;
      await Promise.all([
        clientToClose?.close({ code: 1006, reason: 'simulated-offline' }),
        serverToClose?.close(),
      ]);
    },
    releaseHold: () => {
      holding = false;
      pendingClients.splice(0).forEach(wireClient);
    },
  };
}
