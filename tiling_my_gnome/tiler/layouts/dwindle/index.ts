import type { Arrangement, Boundary, Layout, LayoutParams, Rect } from '../index.js';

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
            const sideBySide = remaining.width > remaining.height * params.splitWidthMultiplier;
            if (sideBySide) {
                const width = Math.round(remaining.width * ratio);
                cells.push({ ...remaining, width });
                boundaries.push({
                    axis: 'x', position: remaining.x + width, start: remaining.x, length: remaining.width,
                    before: [index], after: rest, target: { kind: 'split', index },
                });
                remaining = { ...remaining, x: remaining.x + width, width: remaining.width - width };
            } else {
                const height = Math.round(remaining.height * ratio);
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
