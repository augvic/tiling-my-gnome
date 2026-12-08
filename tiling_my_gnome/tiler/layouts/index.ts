import type { LayoutName, MasterOrientation } from '../../configuration/index.js';

import { Columns } from './columns/index.js';
import { Dwindle } from './dwindle/index.js';
import { Grid } from './grid/index.js';
import { Master } from './master/index.js';
import { Monocle } from './monocle/index.js';
import { WeightedSplit } from './weighted_split/index.js';

export interface Size {
    readonly width: number;
    readonly height: number;
}

/** An axis-aligned rectangle in stage (logical pixel) coordinates. */
export interface Rect extends Size {
    readonly x: number;
    readonly y: number;
}

/** Tunables a layout may use; each layout ignores what it does not need. */
export interface LayoutParams {
    /** Share of the master area (master layout), 0..1. */
    readonly masterRatio: number;
    /** Dwindle: share kept by window i when its region is split (index = window index). */
    readonly splits: readonly number[];
    /** Default share for a dwindle split that was never resized. */
    readonly defaultSplit: number;
    /** Relative sizes by window index for evenly-stacked rows/columns (master, columns). */
    readonly weights: readonly number[];
    readonly masterCount: number;
    readonly masterOrientation: MasterOrientation;
    readonly splitWidthMultiplier: number;
    /** Minimum cell dimensions, including its share of the gap and border. */
    readonly minimums?: readonly Size[];
    /** Grid: the resized proportions, or null while it is still even. */
    readonly grid: GridState | null;
}

/**
 * The proportions of a resized Grid. It is either arranged by rows (each
 * row has its own height and splits its own width) or, for a complete
 * grid, by columns (each column has its own width and splits its own
 * height). Dragging a line switches to whichever arrangement that line
 * needs; both sets of weights are kept, so switching back restores the
 * previous alignment.
 */
export interface GridState {
    /** The window count the state was made for; another count starts even again. */
    readonly count: number;
    mode: 'rows' | 'columns';
    /** Rows mode: relative height of each row. */
    rowWeights: number[];
    /** Rows mode: relative width of each window within its row. */
    rowColumns: number[][];
    /** Columns mode: relative width of each column. */
    columnWeights: number[];
    /** Columns mode: relative height of each window within its column. */
    columnRows: number[][];
}

/** Which grid weights a dragged line changes. */
export type GridTargetOperation =
    /** The line between two whole rows (rows mode). */
    | 'row-heights'
    /** A line between two windows of one row. */
    | 'row-split'
    /** A line between two windows of one column (complete grids). */
    | 'column-split';

/** Which tunable a boundary controls, and how its position maps to it. */
export type BoundaryTarget =
    | { readonly kind: 'split'; readonly index: number }
    | { readonly kind: 'master'; readonly mapping: 'direct' | 'inverse' | 'center-start' | 'center-end' }
    | { readonly kind: 'weights'; readonly first: number; readonly second: number }
    | {
        readonly kind: 'grid';
        readonly operation: GridTargetOperation;
        readonly count: number;
        /** The row (row-split) or column (column-split) the line is in; unused for row-heights. */
        readonly line: number;
        /** The two neighbors along that line: row indices or column indices. */
        readonly first: number;
        readonly second: number;
    };

/**
 * A line between cells that the user can drag. Its position is
 * `start + fraction × length`; moving it changes `target`.
 */
export interface Boundary {
    readonly axis: 'x' | 'y';
    readonly position: number;
    readonly start: number;
    readonly length: number;
    /** Window indices whose cell ends on this line. */
    readonly before: readonly number[];
    /** Window indices whose cell starts on this line. */
    readonly after: readonly number[];
    readonly target: BoundaryTarget;
}

/** A layout's answer: one cell per window, plus the draggable lines between them. */
export interface Arrangement {
    readonly cells: Rect[];
    readonly boundaries: Boundary[];
}

/** Contract every layout algorithm fulfills: N windows → N cells. */
export interface Layout {
    arrange(area: Rect, count: number, params: LayoutParams): Arrangement;
}

/**
 * Layouts — the registry of layout algorithms; picks one by name and
 * provides the order used to cycle between them.
 */
export class Layouts {
    private readonly byName: Record<LayoutName, Layout>;

    constructor(
        dwindle: Dwindle,
        master: Master,
        grid: Grid,
        columns: Columns,
        monocle: Monocle,
    ) {
        this.byName = { dwindle, master, grid, columns, monocle };
    }

    arrange(name: LayoutName, area: Rect, count: number, params: LayoutParams): Arrangement {
        if (count <= 0)
            return { cells: [], boundaries: [] };
        const arrangement = this.byName[name].arrange(area, count, params);
        if (name === 'dwindle' && params.minimums && !fitsMinimums(arrangement, params.minimums)) {
            const grid = this.byName.grid.arrange(area, count, params);
            if (fitsMinimums(grid, params.minimums))
                return grid;
        }
        return arrangement;
    }

    next(name: LayoutName, order: readonly LayoutName[]): LayoutName {
        const index = order.indexOf(name);
        return order[(index + 1) % order.length] ?? name;
    }
}

function fitsMinimums(arrangement: Arrangement, minimums: readonly Size[]): boolean {
    return arrangement.cells.every((cell, index) =>
        cell.width >= (minimums[index]?.width ?? 0) && cell.height >= (minimums[index]?.height ?? 0));
}

export { Columns, Dwindle, Grid, Master, Monocle, WeightedSplit };
