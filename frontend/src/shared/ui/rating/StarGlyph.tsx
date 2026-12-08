import { useId } from 'react';

const STAR_VIEWBOX_SIZE = 256;
const STAR_STROKE_WIDTH = 14;
const STAR_POLYGON_POINTS =
  '128,26 158,90 228,100 176,148 189,218 128,184 67,218 80,148 28,100 98,90';
const MIN_FILL_RATIO = 0;
const MAX_FILL_RATIO = 1;

type StarGlyphProps = {
  size: number;
  fillRatio: number;
};

export function StarGlyph({ size, fillRatio }: StarGlyphProps) {
  const clipId = useId();
  const clamped = Math.min(MAX_FILL_RATIO, Math.max(MIN_FILL_RATIO, fillRatio));

  if (clamped >= MAX_FILL_RATIO) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${STAR_VIEWBOX_SIZE} ${STAR_VIEWBOX_SIZE}`}
        aria-hidden="true"
        className="shrink-0 text-star"
      >
        <polygon
          points={STAR_POLYGON_POINTS}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={STAR_STROKE_WIDTH}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (clamped <= MIN_FILL_RATIO) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${STAR_VIEWBOX_SIZE} ${STAR_VIEWBOX_SIZE}`}
        aria-hidden="true"
        className="shrink-0 text-fg-muted"
      >
        <polygon
          points={STAR_POLYGON_POINTS}
          fill="none"
          stroke="currentColor"
          strokeWidth={STAR_STROKE_WIDTH}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${STAR_VIEWBOX_SIZE} ${STAR_VIEWBOX_SIZE}`}
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={0}
            y={0}
            width={Math.round(STAR_VIEWBOX_SIZE * clamped)}
            height={STAR_VIEWBOX_SIZE}
          />
        </clipPath>
      </defs>
      <polygon
        points={STAR_POLYGON_POINTS}
        fill="none"
        stroke="currentColor"
        strokeWidth={STAR_STROKE_WIDTH}
        strokeLinejoin="round"
        className="text-fg-muted"
      />
      <polygon
        clipPath={`url(#${clipId})`}
        points={STAR_POLYGON_POINTS}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={STAR_STROKE_WIDTH}
        strokeLinejoin="round"
        className="text-star"
      />
    </svg>
  );
}
