// USER NOT FOUND / CHANGING THE WATER cards: still pictures, always sent with 200.
import { NOTICES } from '../assets/generated/notices';
import { image } from './svg';
import type { Theme } from './aquarium';
export type NoticeKind = 'notFound' | 'outage';
export function renderNotice(kind: NoticeKind, theme: Theme, scale: 2 | 3 | 4): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${248 * scale}" height="${136 * scale}" viewBox="0 0 248 136" shape-rendering="crispEdges">`
    + `<style>image{image-rendering:pixelated;image-rendering:optimizeSpeed}</style>${image(NOTICES[kind][theme], 0, 0, 248, 136)}</svg>`;
}
