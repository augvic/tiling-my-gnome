import type { Configuration } from '../../configuration/index.js';
import type { Tiler } from '../../tiler/index.js';

/** ResizeRatio — grow (+1) or shrink (-1) the focused tiled window by one step. */
export class ResizeRatio {
    constructor(
        private readonly tiler: Tiler,
        private readonly configuration: Configuration,
    ) {}

    execute(sign: 1 | -1): void {
        this.tiler.resizeFocused(sign * this.configuration.current.ratioStep);
    }
}
