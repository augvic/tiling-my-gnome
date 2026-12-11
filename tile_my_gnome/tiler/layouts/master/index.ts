import type { Arrangement, Boundary, Layout, LayoutParams, Rect } from '../index.js';
import type { WeightedSplit } from '../weighted_split/index.js';

/**
 * Master — the first `masterCount` windows share the master area; the rest
 * stack beside it. Orientation places the master left, right, top, bottom
 * or in the center (stack split to both sides). The master edge and every
 * line inside the master area or the stack can be dragged.
 */
export class Master implements Layout {
    constructor(private readonly weightedSplit: WeightedSplit) {}

    arrange(area: Rect, count: number, params: LayoutParams): Arrangement {
        const masterCount = Math.min(Math.max(1, params.masterCount), count);
        const masters = this.range(0, masterCount);
        const stack = this.range(masterCount, count);
        const orientation = params.masterOrientation;
        const vertical = orientation === 'top' || orientation === 'bottom';
        const ratio = params.masterRatio;

        if (stack.length === 0)
            return this.place(count, [this.weightedSplit.split(area, masters, params.weights, !vertical)], [masters], []);

        if (orientation === 'center' && stack.length >= 2) {
            const masterWidth = Math.round(area.width * ratio);
            const sideWidth = Math.floor((area.width - masterWidth) / 2);
            const left: Rect = { ...area, width: sideWidth };
            const center: Rect = { ...area, x: area.x + sideWidth, width: masterWidth };
            const right: Rect = { ...area, x: area.x + sideWidth + masterWidth, width: area.width - sideWidth - masterWidth };
            // Alternate right/left so the order still reads "next window, next slot".
            const rightIndices = stack.filter((_index, slot) => slot % 2 === 0);
            const leftIndices = stack.filter((_index, slot) => slot % 2 === 1);
            const edges: Boundary[] = [
                {
                    axis: 'x', position: center.x, start: area.x, length: area.width,
                    before: leftIndices, after: masters, target: { kind: 'master', mapping: 'center-start' },
                },
                {
                    axis: 'x', position: right.x, start: area.x, length: area.width,
                    before: masters, after: rightIndices, target: { kind: 'master', mapping: 'center-end' },
                },
            ];
            return this.place(count, [
                this.weightedSplit.split(center, masters, params.weights, false),
                this.weightedSplit.split(right, rightIndices, params.weights, false),
                this.weightedSplit.split(left, leftIndices, params.weights, false),
            ], [masters, rightIndices, leftIndices], edges);
        }

        const side = orientation === 'center' ? 'left' : orientation;
        const horizontal = side === 'left' || side === 'right';
        const length = horizontal ? area.width : area.height;
        const start = horizontal ? area.x : area.y;
        const masterLength = Math.round(length * ratio);
        const masterFirst = side === 'left' || side === 'top';
        const line = masterFirst ? start + masterLength : start + length - masterLength;

        const firstPart: Rect = horizontal
            ? { ...area, width: line - area.x }
            : { ...area, height: line - area.y };
        const secondPart: Rect = horizontal
            ? { ...area, x: line, width: area.x + area.width - line }
            : { ...area, y: line, height: area.y + area.height - line };
        const masterArea = masterFirst ? firstPart : secondPart;
        const stackArea = masterFirst ? secondPart : firstPart;

        const edge: Boundary = {
            axis: horizontal ? 'x' : 'y',
            position: line,
            start,
            length,
            before: masterFirst ? masters : stack,
            after: masterFirst ? stack : masters,
            target: { kind: 'master', mapping: masterFirst ? 'direct' : 'inverse' },
        };
        return this.place(count, [
            this.weightedSplit.split(masterArea, masters, params.weights, vertical),
            this.weightedSplit.split(stackArea, stack, params.weights, vertical),
        ], [masters, stack], [edge]);
    }

    /** Puts every part's cells back in window order and gathers all boundaries. */
    private place(count: number, parts: Arrangement[], indices: number[][], edges: Boundary[]): Arrangement {
        const cells: Rect[] = new Array<Rect>(count);
        parts.forEach((part, partIndex) => {
            (indices[partIndex] ?? []).forEach((windowIndex, slot) => {
                const cell = part.cells[slot];
                if (cell)
                    cells[windowIndex] = cell;
            });
        });
        return { cells, boundaries: [...edges, ...parts.flatMap(part => part.boundaries)] };
    }

    private range(from: number, to: number): number[] {
        return Array.from({ length: Math.max(0, to - from) }, (_, offset) => from + offset);
    }
}
