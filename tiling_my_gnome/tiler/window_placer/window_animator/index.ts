import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';

import type { Configuration } from '../../../configuration/index.js';
import type { Rect } from '../../layouts/index.js';

/** How long after a move request we still wait for the window to actually change. */
const PENDING_MS = 600;

/**
 * WindowAnimator — makes layout changes glide instead of teleport.
 * Before a window is moved it remembers where the window *looks* like it
 * is; when Mutter applies the new geometry, it puts the window back there
 * visually (translation + scale) and eases it into its new place.
 */
export class WindowAnimator {
    private readonly origins = new Map<Meta.Window, Rect>();
    private readonly expiry = new Map<Meta.Window, number>();
    private readonly watched = new Set<Meta.Window>();
    /** Windows whose transform we are currently animating (and may therefore reset). */
    private readonly owned = new Set<Meta.Window>();

    constructor(private readonly configuration: Configuration) {}

    get enabled(): boolean {
        return this.configuration.current.animationsEnabled;
    }

    /** Call right before moving/resizing `window`. */
    prepare(window: Meta.Window): void {
        const actor = this.actorOf(window);
        if (!actor)
            return;
        this.watch(window);
        this.origins.set(window, this.visualRect(window, actor));

        const previous = this.expiry.get(window);
        if (previous !== undefined)
            GLib.source_remove(previous);
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PENDING_MS, () => {
            this.expiry.delete(window);
            this.origins.delete(window);
            return GLib.SOURCE_REMOVE;
        });
        this.expiry.set(window, id);
    }

    /** Snaps a window to its real geometry, dropping an animation of ours (never GNOME's own). */
    reset(window: Meta.Window): void {
        this.origins.delete(window);
        const actor = this.actorOf(window);
        if (!actor || !this.owned.delete(window))
            return;
        for (const property of ['translation-x', 'translation-y', 'scale-x', 'scale-y'])
            actor.remove_transition(property);
        actor.set_translation(0, 0, 0);
        actor.set_scale(1, 1);
    }

    forget(window: Meta.Window): void {
        const id = this.expiry.get(window);
        if (id !== undefined)
            GLib.source_remove(id);
        this.expiry.delete(window);
        this.origins.delete(window);
        this.owned.delete(window);
        if (this.watched.delete(window))
            window.disconnectObject(this);
    }

    destroy(): void {
        for (const window of [...this.watched]) {
            this.reset(window);
            this.forget(window);
        }
    }

    private watch(window: Meta.Window): void {
        if (this.watched.has(window))
            return;
        this.watched.add(window);
        window.connectObject(
            'position-changed', () => this.onGeometryChanged(window),
            'size-changed', () => this.onGeometryChanged(window),
            'unmanaging', () => this.forget(window),
            this);
    }

    private onGeometryChanged(window: Meta.Window): void {
        const origin = this.origins.get(window);
        const actor = this.actorOf(window);
        if (!origin || !actor)
            return;
        const frame = window.get_frame_rect();
        if (frame.width <= 0 || frame.height <= 0)
            return;
        const buffer = window.get_buffer_rect();

        // Scale around the frame's top-left corner, so translation is just "frame offset".
        actor.set_pivot_point(
            buffer.width > 0 ? (frame.x - buffer.x) / buffer.width : 0,
            buffer.height > 0 ? (frame.y - buffer.y) / buffer.height : 0);
        actor.set_translation(origin.x - frame.x, origin.y - frame.y, 0);
        actor.set_scale(origin.width / frame.width, origin.height / frame.height);
        this.owned.add(window);
        actor.ease({
            translationX: 0,
            translationY: 0,
            scaleX: 1,
            scaleY: 1,
            duration: this.configuration.current.animationDuration,
            mode: Clutter.AnimationMode.EASE_OUT_QUINT,
            // A replaced (unfinished) animation must not drop ownership of the new one.
            onStopped: (finished: boolean) => {
                if (finished)
                    this.owned.delete(window);
            },
        });
    }

    /** Where the window currently appears on screen, including a running animation. */
    private visualRect(window: Meta.Window, actor: Meta.WindowActor): Rect {
        const frame = window.get_frame_rect();
        return {
            x: frame.x + actor.translation_x,
            y: frame.y + actor.translation_y,
            width: frame.width * actor.scale_x,
            height: frame.height * actor.scale_y,
        };
    }

    private actorOf(window: Meta.Window): Meta.WindowActor | null {
        return window.get_compositor_private() as Meta.WindowActor | null;
    }
}
