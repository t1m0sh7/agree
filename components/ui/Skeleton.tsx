type Props = { width?: number | string; height?: number };

/** Полоска на месте будущего текста. */
export function Skeleton({ width = "100%", height = 11 }: Props) {
  return <i className="b" style={{ width, height }} />;
}
