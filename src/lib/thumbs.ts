import type { MediaMeta } from './types';


/**
 * CSS background values that show the sprite frame for a given source time.
 * Frames are scaled by height and centre-cropped horizontally so the filmstrip
 * keeps the source aspect instead of stretching it.
 */
export function spriteStyle(
  media: MediaMeta,
  sourceTime: number,
  cellW: number,
  cellH: number,
) {
  const cols = media.spriteCols;
  const fps = media.spriteFps ?? 2;
  const rows = Math.ceil(media.spriteFrames / cols);
  const frame = Math.min(
    media.spriteFrames - 1,
    Math.max(0, Math.round(sourceTime * fps)),
  );
  const col = frame % cols;
  const row = Math.floor(frame / cols);

  const scale = cellH / media.spriteRowHeight;
  const frameW = media.spriteColWidth * scale;
  const x = -col * frameW + Math.min(0, (frameW - cellW) / 2);
  const y = -row * cellH;

  return {
    backgroundImage: `url(${media.sprite})`,
    backgroundSize: `${cols * frameW}px ${rows * cellH}px`,
    backgroundPosition: `${x}px ${y}px`,
    backgroundRepeat: 'no-repeat',
  } as const;
}
