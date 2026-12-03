import type { Tiler } from '../../tiler/index.js';

/** Retile — re-apply the layout of the active workspace. */
export class Retile {
    constructor(private readonly tiler: Tiler) {}

    execute(): void {
        this.tiler.arrangeActiveWorkspace();
    }
}
