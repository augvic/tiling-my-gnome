import type { Arrangement, Boundary, Layout, LayoutParams, Rect, Size } from '../index.js';

type Axis = Boundary['axis'];
type Split = { readonly axis: Axis; readonly length: number };

/**
 * Dwindle — Hyprland's default: every new window halves the space left by
 * the previous one, alternating direction by the shape of that space.
 * Each split keeps its own ratio, so any line between windows can be dragged.
 *
 *   2 windows: ┃ A ┃ B ┃        3 windows: ┃ A ┃ B ┃
 *                                           ┃   ┣━━━┫
 *                                           ┃   ┃ C ┃
 */
export class Dwindle implements Layout {
    arrange(area: Rect, count: number, params: LayoutParams): Arrangement {
        const nominal = this.build(area, count, params);
        if (!params.minimums || nominal.cells.every((cell, index) => fits(cell, params.minimums?.[index])))
            return nominal;

        const sizes = Array.from({ length: count }, (_, index) => params.minimums?.[index] ?? { width: 0, height: 0 });
        const axes = nominal.boundaries.map(boundary => boundary.axis);
        const original = minimumRegions(sizes, area, axes);
        const regions = original[0]?.length ? original : minimumRegions(sizes, area);
        if (!regions[0]?.length)
            return nominal;

        return this.build(area, count, params, (remaining, index, ratio) => {
            const preferred = axes[index];
            const suffix = regions[index + 1];
            const first = sizes[index];
            const preferredRemainder = remainderSize(remaining, first, suffix, preferred);
            const axis = Number.isFinite(preferredRemainder) ? preferred : otherAxis(preferred);
            const rest = axis === preferred ? preferredRemainder : remainderSize(remaining, first, suffix, axis);
            const dimension = axis === 'x' ? 'width' : 'height';
            const length = Math.max(first[dimension], Math.min(remaining[dimension] - rest, Math.round(remaining[dimension] * ratio)));
            return { axis, length };
        });
    }

    private build(area: Rect, count: number, params: LayoutParams,
        chooseSplit?: (remaining: Rect, index: number, ratio: number) => Split): Arrangement {
        const cells: Rect[] = [];
        const boundaries: Boundary[] = [];
        let remaining = area;

        for (let index = 0; index < count; index++) {
            if (index === count - 1) {
                cells.push(remaining);
                break;
            }
            const ratio = params.splits[index] ?? (index === 0 ? params.defaultSplit : 0.5);
            const rest = Array.from({ length: count - index - 1 }, (_, offset) => index + 1 + offset);
            const split = chooseSplit?.(remaining, index, ratio) ?? (remaining.width > remaining.height * params.splitWidthMultiplier
                ? { axis: 'x', length: Math.round(remaining.width * ratio) }
                : { axis: 'y', length: Math.round(remaining.height * ratio) });
            if (split.axis === 'x') {
                const width = split.length;
                cells.push({ ...remaining, width });
                boundaries.push({
                    axis: 'x', position: remaining.x + width, start: remaining.x, length: remaining.width,
                    before: [index], after: rest, target: { kind: 'split', index },
                });
                remaining = { ...remaining, x: remaining.x + width, width: remaining.width - width };
            } else {
                const height = split.length;
                cells.push({ ...remaining, height });
                boundaries.push({
                    axis: 'y', position: remaining.y + height, start: remaining.y, length: remaining.height,
                    before: [index], after: rest, target: { kind: 'split', index },
                });
                remaining = { ...remaining, y: remaining.y + height, height: remaining.height - height };
            }
        }
        return { cells, boundaries };
    }
}

function fits(area: Size, minimum: Size | undefined): boolean {
    return !minimum || (area.width >= minimum.width && area.height >= minimum.height);
}

function otherAxis(axis: Axis): Axis {
    return axis === 'x' ? 'y' : 'x';
}

/** Keep only the smallest feasible width/height combinations for each suffix. */
function minimumRegions(sizes: readonly Size[], area: Size, axes?: readonly Axis[]): Size[][] {
    const regions: Size[][] = new Array(sizes.length);
    let suffix: Size[] = [{ width: 0, height: 0 }];
    for (let index = sizes.length - 1; index >= 0; index--) {
        const first = sizes[index];
        const axis = axes?.[index];
        const candidates: Size[] = [];
        for (const rest of suffix) {
            if (axis !== 'y')
                candidates.push({ width: first.width + rest.width, height: Math.max(first.height, rest.height) });
            if (axis !== 'x')
                candidates.push({ width: Math.max(first.width, rest.width), height: first.height + rest.height });
        }
        candidates.sort((a, b) => a.width - b.width || a.height - b.height);
        let bestHeight = Infinity;
        suffix = candidates.filter(candidate => {
            if (!fits(area, candidate) || candidate.height >= bestHeight)
                return false;
            bestHeight = candidate.height;
            return true;
        });
        regions[index] = suffix;
    }
    return regions;
}

function remainderSize(area: Size, first: Size, options: readonly Size[], axis: Axis): number {
    const dimension = axis === 'x' ? 'width' : 'height';
    const cross = axis === 'x' ? 'height' : 'width';
    if (first[cross] > area[cross])
        return Infinity;
    let smallest = Infinity;
    for (const rest of options) {
        if (rest[cross] <= area[cross] && first[dimension] + rest[dimension] <= area[dimension])
            smallest = Math.min(smallest, rest[dimension]);
    }
    return smallest;
}
