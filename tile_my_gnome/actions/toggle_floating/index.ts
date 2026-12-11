import type { Tiler } from '../../tiler/index.js';

/** ToggleFloating — take the focused window out of the layout, or put it back. */
export class ToggleFloating {
    constructor(private readonly tiler: Tiler) {}

    execute(): void {
        this.tiler.toggleFloating();
    }
}
