import { useResizableSplitPanel } from '@/shared/lib/dom';
import { MAP_SPLIT_BOUNDS } from '../config/map';

export function useResizablePanel(
  storedWidth: number,
  onCommitWidth: (width: number, containerWidth: number | null) => void,
) {
  return useResizableSplitPanel(storedWidth, MAP_SPLIT_BOUNDS, onCommitWidth);
}
