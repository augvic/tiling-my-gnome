import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';

import type { Logger } from '../logger/index.js';
import type { ResizeHandle, Tiler } from '../tiler/index.js';

/**
 * ResizeHandles — the adapter between the mouse and the gaps: an invisible
 * strip over every gap between tiled windows (with a resize cursor) that,
 * when dragged, moves that line and resizes the windows on both sides.
 * Strips sit below all windows, so they never steal clicks from them.
 */
export class ResizeHandles {
    private actors: St.Widget[] = [];
    private drag: { readonly handle: ResizeHandle; readonly grab: Clutter.Grab } | null = null;

    constructor(
        private readonly tiler: Tiler,
        private readonly logger: Logger,
    ) {}

    /** Rebuilds the strips from the current layout (skipped mid-drag). */
    refresh(): void {
        if (this.drag)
            return;
        this.clear();
        try {
            this.actors = this.tiler.resizeHandles().map(handle => this.create(handle));
        } catch (error) {
            this.logger.error('Could not create resize handles', error);
        }
    }

    destroy(): void {
        this.finish(false);
        this.clear();
    }

    private create(handle: ResizeHandle): St.Widget {
        const vertical = handle.boundary.axis === 'x';
        const actor = new St.Widget({
            reactive: true,
            x: handle.rect.x,
            y: handle.rect.y,
            width: handle.rect.width,
            height: handle.rect.height,
        });
        actor.cursor_type = vertical ? Clutter.CursorType.COL_RESIZE : Clutter.CursorType.ROW_RESIZE;

        actor.connect('button-press-event', (_actor, event: Clutter.Event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || this.drag)
                return Clutter.EVENT_PROPAGATE;
            this.drag = { handle, grab: global.stage.grab(actor) };
            this.tiler.beginHandleDrag(handle);
            return Clutter.EVENT_STOP;
        });
        actor.connect('motion-event', (_actor, event: Clutter.Event) => {
            if (this.drag?.handle !== handle)
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = event.get_coords();
            const position = vertical ? x : y;
            this.tiler.dragHandle(handle, position);
            if (vertical)
                actor.set_x(Math.round(position - handle.rect.width / 2));
            else
                actor.set_y(Math.round(position - handle.rect.height / 2));
            return Clutter.EVENT_STOP;
        });
        actor.connect('button-release-event', () => {
            if (this.drag?.handle !== handle)
                return Clutter.EVENT_PROPAGATE;
            this.finish(true);
            return Clutter.EVENT_STOP;
        });

        this.placeBelowWindows(actor);
        return actor;
    }

    /** Mutter keeps window actors on top of other children, so this stays under every window. */
    private placeBelowWindows(actor: St.Widget): void {
        const group = global.window_group;
        group.add_child(actor);
        const firstWindow = group.get_children().find(child => child instanceof Meta.WindowActor);
        if (firstWindow)
            group.set_child_below_sibling(actor, firstWindow);
    }

    private finish(refresh: boolean): void {
        const drag = this.drag;
        if (!drag)
            return;
        this.drag = null;
        drag.grab.dismiss();
        this.tiler.endHandleDrag();
        if (refresh)
            this.refresh();
    }

    private clear(): void {
        for (const actor of this.actors)
            actor.destroy();
        this.actors = [];
    }
}
