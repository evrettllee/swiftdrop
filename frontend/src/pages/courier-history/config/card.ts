// The grid of a card of the history, shared by the card and its skeleton: three rows on a phone,
// six columns on the desktop (the widths of the mockup). The last cell is the chevron.
export const HISTORY_CARD_CLASS =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-transparent bg-surface p-4 shadow-md [grid-template-areas:'no_st'_'rt_rt'_'bot_chev'] lg:grid-cols-[104px_minmax(0,1fr)_88px_72px_132px_16px] lg:gap-3 lg:[grid-template-areas:'no_rt_km_kg_st_chev'] min-[1280px]:grid-cols-[132px_minmax(0,1fr)_148px_96px_152px_20px] min-[1280px]:gap-4 dark:border-border";
