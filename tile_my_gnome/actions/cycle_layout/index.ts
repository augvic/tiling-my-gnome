import type { LayoutIndicator } from '../../layout_indicator/index.js';
import type { Tiler } from '../../tiler/index.js';

/** CycleLayout — next layout for the current workspace/monitor, announced on screen. */
export class CycleLayout {
    constructor(
        private readonly tiler: Tiler,
        private readonly indicator: LayoutIndicator,
    ) {}

    execute(): void {
        const change = this.tiler.cycleLayout();
        if (change)
            this.indicator.showLayout(change.monitor, change.layout);
    }
}
