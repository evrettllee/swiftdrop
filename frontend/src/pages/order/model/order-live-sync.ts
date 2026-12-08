export type JoinSyncActions = {
  reloadOrder: () => void;
  reloadCourier: () => void;
};

const FIRST_JOIN_COUNT = 1;

export function syncOrderAfterJoin(joins: number, actions: JoinSyncActions): void {
  if (joins <= 0) {
    return;
  }

  actions.reloadOrder();

  if (joins > FIRST_JOIN_COUNT) {
    actions.reloadCourier();
  }
}
