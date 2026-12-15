const CARD_GRID_LAYOUT =
  "grid items-center gap-3 [grid-template-areas:'no_st'_'rt_rt'_'sum_chev'] grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[132px_minmax(0,1fr)_148px_minmax(96px,auto)_152px_20px] lg:gap-4 lg:[grid-template-areas:'no_rt_cr_sum_st_chev']";

const CARD_SURFACE_CLASS = 'rounded-lg bg-surface p-4 shadow-md dark:border dark:border-border';

export const ORDER_CARD_CLASS = `${CARD_GRID_LAYOUT} ${CARD_SURFACE_CLASS}`;
export const ORDER_CARD_SHELL_CLASS = `flex flex-col gap-2.5 ${CARD_SURFACE_CLASS}`;
export const ORDER_CARD_LINK_CLASS = `${CARD_GRID_LAYOUT} rounded-md`;
