import type { Boundary } from '../layouts/index.js';
import type { TileGroup } from '../tile_groups/index.js';

const MIN_SHARE = 0.05;
const MAX_SHARE = 0.95;

/**
 * BoundaryResizer — moves one line between tiled windows: turns "this
 * boundary should now sit at position P" into the group's new ratios.
 */
export class BoundaryResizer {
    moveTo(group: TileGroup, boundary: Boundary, position: number): void {
        if (boundary.length <= 0)
            return;
        const fraction = this.clamp((position - boundary.start) / boundary.length);
        const target = boundary.target;

        switch (target.kind) {
        case 'split':
            group.splits[target.index] = fraction;
            break;
        case 'master': {
            const ratio = {
                'direct': fraction,
                'inverse': 1 - fraction,
                'center-start': 1 - 2 * fraction,
                'center-end': 2 * fraction - 1,
            }[target.mapping];
            group.masterRatio = this.clamp(ratio);
            break;
        }
        case 'weights': {
            const total = (group.weights[target.first] ?? 1) + (group.weights[target.second] ?? 1);
            group.weights[target.first] = fraction * total;
            group.weights[target.second] = (1 - fraction) * total;
            break;
        }
        }
    }

    /** Forgets per-slot sizes beyond the windows that remain. */
    trim(group: TileGroup): void {
        const count = group.windows.length;
        group.splits.length = Math.min(group.splits.length, Math.max(0, count - 1));
        group.weights.length = Math.min(group.weights.length, count);
    }

    private clamp(value: number): number {
        return Math.min(MAX_SHARE, Math.max(MIN_SHARE, value));
    }
}
