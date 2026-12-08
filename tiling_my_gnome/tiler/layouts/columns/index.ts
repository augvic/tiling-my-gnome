import type { Arrangement, Layout, LayoutParams, Rect } from '../index.js';
import type { WeightedSplit } from '../weighted_split/index.js';

/** Columns — every window gets a full-height column; columns can be resized. */
export class Columns implements Layout {
    constructor(private readonly weightedSplit: WeightedSplit) {}

    arrange(area: Rect, count: number, params: LayoutParams): Arrangement {
        const indices = Array.from({ length: count }, (_, index) => index);
        return this.weightedSplit.split(area, indices, params.weights, true, params.minimums);
    }
}
