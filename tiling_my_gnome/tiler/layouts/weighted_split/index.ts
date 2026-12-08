import type { Arrangement, Boundary, Rect, Size } from '../index.js';

/**
 * WeightedSplit — cuts an area into consecutive slices (side by side or
 * stacked), sized by each window's weight, and reports the line between
 * every two neighbors as a draggable boundary.
 */
export class WeightedSplit {
    split(area: Rect, indices: readonly number[], weights: readonly number[], sideBySide: boolean,
        minimums?: readonly Size[]): Arrangement {
        const cells: Rect[] = [];
        const boundaries: Boundary[] = [];
        if (indices.length === 0)
            return { cells, boundaries };

        const weightOf = (index: number): number => Math.max(0.05, weights[index] ?? 1);
        const total = indices.reduce((sum, index) => sum + weightOf(index), 0);
        const start = sideBySide ? area.x : area.y;
        const length = sideBySide ? area.width : area.height;
        const edges: number[] = [start];
        let accumulated = 0;
        for (const index of indices) {
            accumulated += weightOf(index);
            edges.push(start + Math.round((length * accumulated) / total));
        }
        if (minimums) {
            const dimension = sideBySide ? 'width' : 'height';
            const sizes = fitSliceSizes(
                indices.map((_index, slot) => edges[slot + 1] - edges[slot]),
                indices.map(index => minimums[index]?.[dimension] ?? 0));
            sizes.forEach((size, slot) => { edges[slot + 1] = edges[slot] + size; });
        }

        indices.forEach((_index, slot) => {
            const from = edges[slot] ?? start;
            const to = edges[slot + 1] ?? start + length;
            cells.push(sideBySide ? { ...area, x: from, width: to - from } : { ...area, y: from, height: to - from });
        });

        for (let slot = 0; slot + 1 < indices.length; slot++) {
            const first = indices[slot];
            const second = indices[slot + 1];
            const pairStart = edges[slot];
            const pairEnd = edges[slot + 2];
            const position = edges[slot + 1];
            if (first === undefined || second === undefined || pairStart === undefined || pairEnd === undefined || position === undefined)
                continue;
            boundaries.push({
                axis: sideBySide ? 'x' : 'y',
                position,
                start: pairStart,
                length: pairEnd - pairStart,
                before: [first],
                after: [second],
                target: { kind: 'weights', first, second },
            });
        }
        return { cells, boundaries };
    }
}

/** Fill deficits using the spare space of each slice in proportion to its slack. */
export function fitSliceSizes(sizes: readonly number[], minimums: readonly number[]): readonly number[] {
    const slack = sizes.map((size, index) => size - (minimums[index] ?? 0));
    let deficit = 0;
    let spare = 0;
    for (const available of slack) {
        deficit += Math.max(0, -available);
        spare += Math.max(0, available);
    }
    if (deficit === 0 || deficit > spare)
        return sizes;

    return sizes.map((size, index) => {
        const available = slack[index];
        if (available <= 0)
            return size - available;
        const donated = Math.round(deficit * available / spare);
        deficit -= donated;
        spare -= available;
        return size - donated;
    });
}
