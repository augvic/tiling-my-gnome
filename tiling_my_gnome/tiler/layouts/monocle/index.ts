import type { Arrangement, Layout, LayoutParams, Rect } from '../index.js';

/** Monocle — every window fills the whole area; focus decides which one shows. */
export class Monocle implements Layout {
    arrange(area: Rect, count: number, _params: LayoutParams): Arrangement {
        return { cells: Array.from({ length: count }, () => area), boundaries: [] };
    }
}
