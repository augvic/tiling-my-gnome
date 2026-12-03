import type { Arrangement, Layout, LayoutParams, Rect } from '../index.js';

/** Grid — as square as possible; the last row stretches to fill the width. */
export class Grid implements Layout {
    arrange(area: Rect, count: number, _params: LayoutParams): Arrangement {
        const columns = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / columns);
        const cells: Rect[] = [];

        for (let row = 0; row < rows; row++) {
            const inRow = Math.min(columns, count - row * columns);
            const y = area.y + Math.round((area.height * row) / rows);
            const nextY = area.y + Math.round((area.height * (row + 1)) / rows);
            for (let column = 0; column < inRow; column++) {
                const x = area.x + Math.round((area.width * column) / inRow);
                const nextX = area.x + Math.round((area.width * (column + 1)) / inRow);
                cells.push({ x, y, width: nextX - x, height: nextY - y });
            }
        }
        return { cells, boundaries: [] };
    }
}
