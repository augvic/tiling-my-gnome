import type Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';

import type { Rect, Size } from '../layouts/index.js';
import type { WindowAnimator } from './window_animator/index.js';
import type { RevealGate, RevealListener, WindowReveal } from './window_reveal/index.js';

/**
 * WindowPlacer — the only component that actually moves and resizes
 * windows: glides existing ones, and pops new ones in once they are placed.
 */
export class WindowPlacer {
    constructor(
        private readonly animator: WindowAnimator,
        private readonly reveal: WindowReveal,
    ) {}

    /** A new window is about to appear: keep it invisible until it sits in its tile. */
    hideUntilPlaced(window: Meta.Window): void {
        this.reveal.hide(window);
    }

    /** Shows a window hidden by hideUntilPlaced where it is (e.g. it turned out to float). */
    showNow(window: Meta.Window): void {
        this.reveal.show(window);
    }

    /** A hidden window that will not be tiled appears where it is, once ready. */
    revealInPlace(window: Meta.Window): void {
        this.reveal.expectAnywhere(window);
    }

    setRevealGate(gate: RevealGate): void {
        this.reveal.setGate(gate);
    }

    isHidden(window: Meta.Window): boolean {
        return this.reveal.isHidden(window);
    }

    onRevealed(listener: RevealListener): void {
        this.reveal.onRevealed(listener);
    }

    /** Undoes states that would fight the layout (maximized). */
    prepare(window: Meta.Window): void {
        if (window.is_maximized())
            window.unmaximize();
    }

    rememberWorkspaceOrigin(window: Meta.Window): boolean {
        return this.animator.enabled && !this.reveal.isHidden(window) && this.animator.rememberWorkspaceOrigin(window);
    }

    cancelWorkspaceTransfer(window: Meta.Window): void {
        this.animator.cancelWorkspaceTransfer(window);
    }

    restoreWorkspaceOrigins(workspace: Meta.Workspace): void {
        if (this.animator.enabled)
            this.animator.restoreWorkspaceOrigins(workspace);
    }

    minimumSize(window: Meta.Window): Size {
        const [hasMinimum, minimumWidth, minimumHeight] = window.get_min_size();
        if (!hasMinimum)
            return { width: 1, height: 1 };

        // Mutter reports size hints in client coordinates. Tiles describe the visible frame.
        const frame = window.client_rect_to_frame_rect(new Mtk.Rectangle({ width: minimumWidth, height: minimumHeight }));
        return { width: Math.max(1, frame.width), height: Math.max(1, frame.height) };
    }

    /** Finds a reachable tile when the requested layout could not fit the client minimum. */
    fitMinimumSize(rect: Rect, minimum: Size, workArea: Rect): Rect {
        const width = Math.max(rect.width, minimum.width);
        const height = Math.max(rect.height, minimum.height);
        if (width === rect.width && height === rect.height)
            return rect;

        // Keep the tile's origin when possible and make room at the work area's far edge.
        const x = width > rect.width
            ? Math.min(rect.x, workArea.x + Math.max(0, workArea.width - width))
            : rect.x;
        const y = height > rect.height
            ? Math.min(rect.y, workArea.y + Math.max(0, workArea.height - height))
            : rect.y;
        return { x, y, width, height };
    }

    /** Moves `window` to `rect`; glides there when `animate` and animations are on. */
    place(window: Meta.Window, rect: Rect, animate: boolean): void {
        if (this.reveal.isHidden(window))
            this.reveal.expect(window, rect);
        const frame = window.get_frame_rect();
        const moving = frame.x !== rect.x || frame.y !== rect.y || frame.width !== rect.width || frame.height !== rect.height;
        if (animate && this.animator.enabled && !this.reveal.isHidden(window)) {
            this.animator.prepare(window, rect, moving);
        } else {
            this.animator.cancelWorkspaceTransfer(window);
            if (moving)
                this.animator.reset(window);
        }
        if (!moving)
            return;
        if (frame.x !== rect.x || frame.y !== rect.y)
            window.move_frame(false, rect.x, rect.y);
        window.move_resize_frame(false, rect.x, rect.y, rect.width, rect.height);
    }

    forget(window: Meta.Window): void {
        this.animator.forget(window);
        this.reveal.forget(window);
    }

    destroy(): void {
        this.reveal.destroy();
        this.animator.destroy();
    }
}

export { WindowAnimator } from './window_animator/index.js';
export { WindowReveal } from './window_reveal/index.js';
export type { RevealGate } from './window_reveal/index.js';
