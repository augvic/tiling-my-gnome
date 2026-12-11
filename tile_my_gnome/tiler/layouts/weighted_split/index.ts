import type { Arrangement, Boundary, Rect } from '../index.js';

/**
 * WeightedSplit — cuts an area into consecutive slices (side by side or
 * stacked), sized by each window's weight, and reports the line between
 * every two neighbors as a draggable boundary.
 */
export class WeightedSplit {
    split(area: Rect, indices: readonly number[], weights: readonly number[], sideBySide: boolean): Arrangement {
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
