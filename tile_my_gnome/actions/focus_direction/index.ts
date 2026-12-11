import type { Direction, Tiler } from '../../tiler/index.js';

/** FocusDirection — focus the nearest window in a direction. */
export class FocusDirection {
    constructor(private readonly tiler: Tiler) {}

    execute(direction: Direction): void {
        this.tiler.focusDirection(direction);
    }
}
