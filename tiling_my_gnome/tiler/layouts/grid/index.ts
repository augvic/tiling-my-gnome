import type { Arrangement, Boundary, GridState, Layout, LayoutParams, Rect, Size } from '../index.js';
import { fitSliceSizes } from '../weighted_split/index.js';

/** Rows × columns for a number of windows (filled row by row). */
export interface GridShape {
    readonly rows: number;
    readonly columns: number;
    /** Windows in each row; only the last row may be shorter. */
    readonly rowLengths: readonly number[];
    /** Every row is full, so columns line up and can be resized one by one. */
    readonly complete: boolean;
}

/**
 * Grid — as square as possible, filled row by row; the last row stretches
 * to fill the width. Every line can be dragged: within a row, between rows
 * and — when the grid is complete — within a single column (see GridState).
 */
export class Grid implements Layout {
    static shape(count: number): GridShape {
        const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
        const rows = Math.max(1, Math.ceil(count / columns));
        const rowLengths = Array.from({ length: rows }, (_, row) => Math.min(columns, count - row * columns));
        return { rows, columns, rowLengths, complete: count === rows * columns };
    }

    arrange(area: Rect, count: number, params: LayoutParams): Arrangement {
        const shape = Grid.shape(count);
        const state = params.grid?.count === count ? params.grid : null;
        return shape.complete && state?.mode === 'columns'
            ? this.byColumns(area, count, shape, state, params.minimums)
            : this.byRows(area, count, shape, state, params.minimums);
    }

    private byRows(area: Rect, count: number, shape: GridShape, state: GridState | null,
        minimums?: readonly Size[]): Arrangement {
        const cells: Rect[] = [];
        const boundaries: Boundary[] = [];
        const index = (row: number, column: number): number => row * shape.columns + column;
        const minHeight = shape.rowLengths.map((length, row) =>
            Math.max(...Array.from({ length }, (_, column) => minimums?.[index(row, column)]?.height ?? 0)));
        const rowY = this.edges(area.y, area.height, this.weights(state?.rowWeights, shape.rows), minHeight);

        shape.rowLengths.forEach((length, row) => {
            const minWidth = Array.from({ length }, (_, column) => minimums?.[index(row, column)]?.width ?? 0);
            const columnX = this.edges(area.x, area.width, this.weights(state?.rowColumns[row], length), minWidth);
            const top = rowY[row] ?? area.y;
            const bottom = rowY[row + 1] ?? area.y + area.height;
            for (let column = 0; column < length; column++) {
                const left = columnX[column] ?? area.x;
                const right = columnX[column + 1] ?? area.x + area.width;
                cells[index(row, column)] = { x: left, y: top, width: right - left, height: bottom - top };
                if (column + 1 < length) {
                    boundaries.push(this.line('x', columnX, column, [index(row, column)], [index(row, column + 1)],
                        { operation: 'row-split', count, line: row, first: column, second: column + 1 }));
                }
            }
        });

        for (let row = 0; row + 1 < shape.rows; row++) {
            if (shape.complete) {
                // Each column's piece of the line can move on its own (switches to columns mode).
                for (let column = 0; column < shape.columns; column++) {
                    boundaries.push(this.line('y', rowY, row, [index(row, column)], [index(row + 1, column)],
                        { operation: 'column-split', count, line: column, first: row, second: row + 1 }));
                }
            } else {
                const above = Array.from({ length: shape.rowLengths[row] ?? 0 }, (_, column) => index(row, column));
                const below = Array.from({ length: shape.rowLengths[row + 1] ?? 0 }, (_, column) => index(row + 1, column));
                boundaries.push(this.line('y', rowY, row, above, below,
                    { operation: 'row-heights', count, line: 0, first: row, second: row + 1 }));
            }
        }
        return { cells, boundaries };
    }

    private byColumns(area: Rect, count: number, shape: GridShape, state: GridState,
        minimums?: readonly Size[]): Arrangement {
        const cells: Rect[] = [];
        const boundaries: Boundary[] = [];
        const index = (row: number, column: number): number => row * shape.columns + column;
        const minWidth = Array.from({ length: shape.columns }, (_, column) =>
            Math.max(...Array.from({ length: shape.rows }, (_, row) => minimums?.[index(row, column)]?.width ?? 0)));
        const columnX = this.edges(area.x, area.width, this.weights(state.columnWeights, shape.columns), minWidth);

        for (let column = 0; column < shape.columns; column++) {
            const minHeight = Array.from({ length: shape.rows }, (_, row) => minimums?.[index(row, column)]?.height ?? 0);
            const rowY = this.edges(area.y, area.height, this.weights(state.columnRows[column], shape.rows), minHeight);
            const left = columnX[column] ?? area.x;
            const right = columnX[column + 1] ?? area.x + area.width;
            for (let row = 0; row < shape.rows; row++) {
                const top = rowY[row] ?? area.y;
                const bottom = rowY[row + 1] ?? area.y + area.height;
                cells[index(row, column)] = { x: left, y: top, width: right - left, height: bottom - top };
                if (row + 1 < shape.rows) {
                    boundaries.push(this.line('y', rowY, row, [index(row, column)], [index(row + 1, column)],
                        { operation: 'column-split', count, line: column, first: row, second: row + 1 }));
                }
            }
        }

        // Each row's piece of a column line can move on its own (switches back to rows mode).
        for (let column = 0; column + 1 < shape.columns; column++) {
            for (let row = 0; row < shape.rows; row++) {
                boundaries.push(this.line('x', columnX, column, [index(row, column)], [index(row, column + 1)],
                    { operation: 'row-split', count, line: row, first: column, second: column + 1 }));
            }
        }
        return { cells, boundaries };
    }

    /** The draggable line after slice `slot` of `edges` (its pair span is slots slot and slot + 1). */
    private line(axis: 'x' | 'y', edges: readonly number[], slot: number, before: number[], after: number[],
        target: { operation: 'row-heights' | 'row-split' | 'column-split'; count: number; line: number; first: number; second: number }): Boundary {
        const start = edges[slot] ?? 0;
        const end = edges[slot + 2] ?? start;
        return {
            axis,
            position: edges[slot + 1] ?? start,
            start,
            length: end - start,
            before,
            after,
            target: { kind: 'grid', ...target },
        };
    }

    private weights(saved: readonly number[] | undefined, length: number): number[] {
        return saved && saved.length === length ? [...saved] : Array.from({ length }, () => 1);
    }

    /** Positions of the `weights.length + 1` lines that cut [start, start + length]. */
    private edges(start: number, length: number, weights: readonly number[], minimums: readonly number[]): number[] {
        const total = weights.reduce((sum, weight) => sum + Math.max(0.05, weight), 0);
        const edges = [start];
        let accumulated = 0;
        for (const weight of weights) {
            accumulated += Math.max(0.05, weight);
            edges.push(start + Math.round((length * accumulated) / total));
        }
        const sizes = fitSliceSizes(weights.map((_weight, index) => edges[index + 1] - edges[index]), minimums);
        sizes.forEach((size, index) => { edges[index + 1] = edges[index] + size; });
        return edges;
    }
}
