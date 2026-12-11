import { Grid } from '../layouts/index.js';
import type { Boundary, GridState } from '../layouts/index.js';
import type { TileGroup } from '../tile_groups/index.js';

const MIN_SHARE = 0.05;
const MAX_SHARE = 0.95;

/**
 * BoundaryResizer — moves one line between tiled windows: turns "this
 * boundary should now sit at position P" into the group's new ratios.
 */
export class BoundaryResizer {
    /**
     * Returns true when the move also rearranged other windows (a Grid
     * switching between rows and columns), which should then glide there.
     */
    moveTo(group: TileGroup, boundary: Boundary, position: number): boolean {
        if (boundary.length <= 0)
            return false;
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
        case 'grid':
            return this.moveGridLine(group, target, fraction);
        }
        return false;
    }

    private moveGridLine(group: TileGroup, target: Extract<Boundary['target'], { kind: 'grid' }>, fraction: number): boolean {
        const grid = this.gridOf(group, target.count);
        let restructured = false;
        switch (target.operation) {
        case 'row-heights':
            this.share(grid.rowWeights, target.first, target.second, fraction);
            break;
        case 'row-split':
            if (grid.mode === 'columns') {
                // Back to rows: rows keep the heights they had before; every row takes the current columns.
                grid.mode = 'rows';
                grid.rowColumns = grid.rowColumns.map(row => (row.length === grid.columnWeights.length ? [...grid.columnWeights] : row));
                restructured = true;
            }
            this.share(grid.rowColumns[target.line] ?? [], target.first, target.second, fraction);
            break;
        case 'column-split':
            if (grid.mode === 'rows') {
                // To columns: columns take the widths of the dragged row; every column takes the current rows.
                grid.mode = 'columns';
                grid.columnWeights = [...(grid.rowColumns[target.first] ?? grid.columnWeights)];
                grid.columnRows = grid.columnRows.map(() => [...grid.rowWeights]);
                restructured = true;
            }
            this.share(grid.columnRows[target.line] ?? [], target.first, target.second, fraction);
            break;
        }
        return restructured;
    }

    /** The group's grid state, created even (or recreated) for `count` windows. */
    private gridOf(group: TileGroup, count: number): GridState {
        if (group.grid?.count === count)
            return group.grid;
        const shape = Grid.shape(count);
        const ones = (length: number): number[] => Array.from({ length }, () => 1);
        group.grid = {
            count,
            mode: 'rows',
            rowWeights: ones(shape.rows),
            rowColumns: shape.rowLengths.map(length => ones(length)),
            columnWeights: ones(shape.columns),
            columnRows: Array.from({ length: shape.columns }, () => ones(shape.rows)),
        };
        return group.grid;
    }

    /** Splits the combined weight of two neighbors so the first gets `fraction` of it. */
    private share(weights: number[], first: number, second: number, fraction: number): void {
        const total = (weights[first] ?? 1) + (weights[second] ?? 1);
        weights[first] = fraction * total;
        weights[second] = (1 - fraction) * total;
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
