import type { Tiler } from '../../tiler/index.js';

/** PromoteMaster — move the focused window to the first (master) slot. */
export class PromoteMaster {
    constructor(private readonly tiler: Tiler) {}

    execute(): void {
        this.tiler.promoteMaster();
    }
}
