import type { Rect } from '../layouts/index.js';

/**
 * GapApplier — turns gap settings into geometry. Layouts work on an area
 * grown by half an inner gap; every cell is then shrunk by the same half,
 * so neighbors end up exactly `inner` apart and outer edges exactly
 * `outer` away from the screen edge.
 */
export class GapApplier {
    layoutArea(workArea: Rect, outer: number, inner: number): Rect {
        const low = Math.floor(inner / 2);
        const high = inner - low;
        return {
            x: workArea.x + outer - low,
            y: workArea.y + outer - low,
            width: workArea.width - 2 * outer + low + high,
            height: workArea.height - 2 * outer + low + high,
        };
    }

    /** Shrinks a layout cell to the window frame (also leaving room for the border). */
    windowRect(cell: Rect, inner: number, border: number): Rect {
        const low = Math.floor(inner / 2) + border;
        const high = inner - Math.floor(inner / 2) + border;
        return {
            x: cell.x + low,
            y: cell.y + low,
            width: Math.max(1, cell.width - low - high),
            height: Math.max(1, cell.height - low - high),
        };
    }

    /** The inverse of windowRect: the layout cell a window frame occupies. */
    cellRect(frame: Rect, inner: number, border: number): Rect {
        const low = Math.floor(inner / 2) + border;
        const high = inner - Math.floor(inner / 2) + border;
        return {
            x: frame.x - low,
            y: frame.y - low,
            width: frame.width + low + high,
            height: frame.height + low + high,
        };
    }
}
