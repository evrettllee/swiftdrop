import { LIST_PAGE_SIZES, type ListPageSize, PAGINATION_TEXTS } from '@/shared/config';
import { Select, SELECT_LABEL } from '@/shared/ui/select';

const PAGE_SIZE_OPTIONS = LIST_PAGE_SIZES.map((size) => ({
  value: String(size),
  label: String(size),
}));

type PageSizeSelectProps = {
  value: ListPageSize;
  onChange: (size: ListPageSize) => void;
};

export function PageSizeSelect({ value, onChange }: PageSizeSelectProps) {
  return (
    <Select
      label={PAGINATION_TEXTS.PAGE_SIZE}
      labelMode={SELECT_LABEL.INLINE}
      options={PAGE_SIZE_OPTIONS}
      value={String(value)}
      onChange={(next) => {
        const size = LIST_PAGE_SIZES.find((item) => String(item) === next);

        if (size !== undefined) {
          onChange(size);
        }
      }}
      selectClassName="h-11 lg:h-9 w-auto field-sizing-content text-small"
    />
  );
}
