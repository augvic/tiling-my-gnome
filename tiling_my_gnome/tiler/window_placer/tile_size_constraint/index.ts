import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';

import type { Rect } from '../../layouts/index.js';

/** Gives Mutter an exact tile for clients that accept a size below their hints. */
export const TileSizeConstraint = GObject.registerClass(
    { Implements: [Meta.ExternalConstraint] },
    class TileSizeConstraint extends GObject.Object {
        tile: Rect | null = null;

        vfunc_constrain(_window: Meta.Window, info: Meta.ExternalConstraintInfo): boolean {
            const tile = this.tile;
            const current = info.new_rect;
            if (!tile || (current.x === tile.x && current.y === tile.y
                && current.width === tile.width && current.height === tile.height))
                return true;
            info.set_rect(new Mtk.Rectangle(tile));
            return false;
        }
    },
);
