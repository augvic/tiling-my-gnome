import type { Direction, Tiler } from '../../tiler/index.js';

/** SwapDirection — swap the focused tile with its neighbor (or send it to the next monitor). */
export class SwapDirection {
    constructor(private readonly tiler: Tiler) {}

    execute(direction: Direction): void {
        this.tiler.swapDirection(direction);
    }
}
