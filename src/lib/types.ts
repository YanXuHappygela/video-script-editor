export type Word = {
  id: string;
  text: string;
  start: number;
  end: number;
  para: string;
};

export type Paragraph = {
  id: string;
  speaker: string;
  sceneId: string;
};

export type SceneMeta = {
  id: string;
  label: string;
};

export type Speaker = {
  id: string;
  name: string;
  initial: string;
};

export type MediaMeta = {
  src: string;
  poster: string;
  sprite: string;
  spriteCols: number;
  spriteFrames: number;
  spriteFps?: number;
  duration?: number;
  spriteColWidth: number;
  spriteRowHeight: number;
  width: number;
  height: number;
  fps: number;
};

export type ProjectDoc = {
  title: string;
  media: MediaMeta;
  speakers: Speaker[];
  paragraphs: Paragraph[];
  scenes: SceneMeta[];
  words: Word[];
};

export type Rect = { x: number; y: number; w: number; h: number };

export type Effects = {
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: number;
};

export type AspectKey = 'source' | '16:9' | '9:16' | '1:1' | '4:5' | '4:3';

export const ASPECT_RATIOS: Record<AspectKey, number | null> = {
  source: null,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '1:1': 1,
  '4:5': 4 / 5,
  '4:3': 4 / 3,
};

export const DEFAULT_EFFECTS: Effects = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  grayscale: 0,
};
