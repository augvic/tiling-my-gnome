import type { LayoutName, MasterOrientation } from '../../configuration/index.js';

import { Columns } from './columns/index.js';
import { Dwindle } from './dwindle/index.js';
import { Grid } from './grid/index.js';
import { Master } from './master/index.js';
import { Monocle } from './monocle/index.js';
import { WeightedSplit } from './weighted_split/index.js';

/** An axis-aligned rectangle in stage (logical pixel) coordinates. */
export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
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
}

/** Which tunable a boundary controls, and how its position maps to it. */
export type BoundaryTarget =
    | { readonly kind: 'split'; readonly index: number }
    | { readonly kind: 'master'; readonly mapping: 'direct' | 'inverse' | 'center-start' | 'center-end' }
    | { readonly kind: 'weights'; readonly first: number; readonly second: number };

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
        return this.byName[name].arrange(area, count, params);
    }

    next(name: LayoutName, order: readonly LayoutName[]): LayoutName {
        const index = order.indexOf(name);
        return order[(index + 1) % order.length] ?? name;
    }
}

export { Columns, Dwindle, Grid, Master, Monocle, WeightedSplit };
