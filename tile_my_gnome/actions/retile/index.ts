import type { Tiler } from '../../tiler/index.js';

/**
 * Retile ("Rearrange layout") — rearranges the active workspace: windows
 * taken out of the layout come back and resized proportions return to the
 * defaults, keeping the layout in use.
 */
export class Retile {
    constructor(private readonly tiler: Tiler) {}

    execute(): void {
        this.tiler.resetActiveWorkspace();
    }
}
