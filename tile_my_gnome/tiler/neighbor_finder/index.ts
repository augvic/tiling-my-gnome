import type { Rect } from '../layouts/index.js';

export type Direction = 'left' | 'right' | 'up' | 'down';

export interface NeighborCandidate<T> {
    readonly item: T;
    readonly rect: Rect;
}

/**
 * NeighborFinder — picks the closest rectangle in a direction, preferring
 * ones that overlap the origin on the perpendicular axis (what the eye
 * expects "the window to the left" to mean).
 */
export class NeighborFinder {
    find<T>(from: Rect, candidates: readonly NeighborCandidate<T>[], direction: Direction): T | null {
        const fromCenterX = from.x + from.width / 2;
        const fromCenterY = from.y + from.height / 2;
        let best: T | null = null;
        let bestScore = Number.POSITIVE_INFINITY;

        for (const candidate of candidates) {
            const rect = candidate.rect;
            const centerX = rect.x + rect.width / 2;
            const centerY = rect.y + rect.height / 2;
            const horizontal = direction === 'left' || direction === 'right';

            const along = {
                left: fromCenterX - centerX,
                right: centerX - fromCenterX,
                up: fromCenterY - centerY,
                down: centerY - fromCenterY,
            }[direction];
            if (along <= 0)
                continue;

            const overlap = horizontal
                ? Math.min(from.y + from.height, rect.y + rect.height) - Math.max(from.y, rect.y)
                : Math.min(from.x + from.width, rect.x + rect.width) - Math.max(from.x, rect.x);
            const across = horizontal ? Math.abs(centerY - fromCenterY) : Math.abs(centerX - fromCenterX);
            const score = along + (overlap > 0 ? across * 0.1 : across * 2 + 10000);

            if (score < bestScore) {
                bestScore = score;
                best = candidate.item;
            }
        }
        return best;
    }
}
