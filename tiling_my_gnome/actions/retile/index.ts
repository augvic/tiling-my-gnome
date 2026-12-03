import type { Tiler } from '../../tiler/index.js';

/**
 * Retile — rebuilds the active workspace's tiling from scratch: windows
 * taken out of the layout come back, resized proportions and per-monitor
 * layouts return to the defaults.
 */
export class Retile {
    constructor(private readonly tiler: Tiler) {}

    execute(): void {
        this.tiler.resetActiveWorkspace();
    }
}
