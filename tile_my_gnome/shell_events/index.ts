import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';
import type Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type { Logger } from '../logger/index.js';
import type { Tiler } from '../tiler/index.js';
import type { WindowDecorations } from '../window_decorations/index.js';

const READY_FALLBACK_MS = 1000;
/** What the user does by hand: anything that follows is theirs. */
const USER_INPUT = new Set([Clutter.EventType.BUTTON_PRESS, Clutter.EventType.KEY_PRESS, Clutter.EventType.TOUCH_BEGIN]);
const MONITORS_SETTLE_MS = 500;

/**
 * ShellEvents — the adapter between Mutter/GNOME Shell signals and the
 * extension: each signal becomes one call on the Tiler and/or the
 * decorations. No tiling decision is made here.
 */
export class ShellEvents {
    private readonly watched = new Set<Meta.Window>();
    private readonly pendingActors = new Set<Meta.WindowActor>();
    private readonly timeoutIds = new Set<number>();

    constructor(
        private readonly tiler: Tiler,
        private readonly decorations: WindowDecorations,
        private readonly logger: Logger,
    ) {}

    start(): void {
        global.display.connectObject(
            'window-created', (_display: Meta.Display, window: Meta.Window) => this.onWindowCreated(window),
            'notify::focus-window', () => this.onFocusChanged(),
            'grab-op-begin', (_display: Meta.Display, window: Meta.Window, operation: number) =>
                this.safely(() => this.tiler.beginGrab(window, operation)),
            'grab-op-end', (_display: Meta.Display, window: Meta.Window, operation: number) =>
                this.safely(() => this.tiler.endGrab(window, operation)),
            'window-entered-monitor', (_display: Meta.Display, _monitor: number, window: Meta.Window) =>
                this.safely(() => this.onWindowChanged(window)),
            'workareas-changed', () => this.safely(() => this.tiler.arrangeAll()),
            this);

        // Input tells the user's own maximize from an app's as it opens.
        global.stage.connectObject('captured-event', (_stage: Clutter.Actor, event: Clutter.Event) => {
            if (USER_INPUT.has(event.type()))
                this.safely(() => this.tiler.onUserInput());
            return Clutter.EVENT_PROPAGATE;
        }, this);

        // GNOME animates a window into or out of maximized and fullscreen: the tiler waits for it to finish.
        global.window_manager.connectObject(
            'size-change', (_wm: Shell.WM, actor: Meta.WindowActor) => this.safely(() => {
                const window = actor.get_meta_window();
                if (window && St.Settings.get().enable_animations)
                    this.tiler.holdForShellResize(window);
            }),
            this);

        global.workspace_manager.connectObject(
            'workspace-removed', () => this.safely(() => this.tiler.pruneWorkspaces()),
            'active-workspace-changed', () => this.safely(() => this.tiler.arrangeActiveWorkspace()),
            this);

        Main.layoutManager.connectObject(
            'monitors-changed', () => this.later(MONITORS_SETTLE_MS, () => this.tiler.arrangeAll()),
            this);

        const existing = global.get_window_actors()
            .map(actor => actor.get_meta_window())
            .filter((window): window is Meta.Window => window !== null);
        for (const window of existing)
            this.watch(window);
        this.safely(() => this.tiler.adopt(existing));
        for (const window of existing)
            this.safely(() => this.decorations.trackWindow(window));
        this.onFocusChanged();
    }

    stop(): void {
        global.display.disconnectObject(this);
        global.window_manager.disconnectObject(this);
        global.stage.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        for (const window of this.watched)
            window.disconnectObject(this);
        this.watched.clear();
        for (const actor of this.pendingActors)
            actor.disconnectObject(this);
        this.pendingActors.clear();
        for (const id of this.timeoutIds)
            GLib.source_remove(id);
        this.timeoutIds.clear();
    }

    /** New windows are positioned only after their first frame, or Wayland clients ignore the size. */
    private onWindowCreated(window: Meta.Window): void {
        const actor = window.get_compositor_private() as Meta.WindowActor | null;
        if (!actor) {
            this.later(50, () => this.onWindowCreated(window));
            return;
        }
        this.safely(() => this.tiler.prepareNewWindow(window));
        let done = false;
        const ready = (): void => {
            if (done)
                return;
            done = true;
            actor.disconnectObject(this);
            this.pendingActors.delete(actor);
            if (window.get_compositor_private() === null)
                return;
            this.watch(window);
            this.tiler.trackWindow(window);
            this.tiler.revealIfUntiled(window);
            this.decorations.trackWindow(window);
        };
        this.pendingActors.add(actor);
        actor.connectObject('first-frame', () => this.safely(ready), this);
        this.later(READY_FALLBACK_MS, ready);
    }

    private watch(window: Meta.Window): void {
        if (this.watched.has(window))
            return;
        this.watched.add(window);
        const changed = (): void => this.safely(() => this.onWindowChanged(window));
        window.connectObject(
            'unmanaging', () => this.safely(() => this.onWindowGone(window)),
            'workspace-changed', changed,
            'notify::minimized', changed,
            'notify::fullscreen', changed,
            'notify::maximized-horizontally', changed,
            'notify::maximized-vertically', changed,
            'position-changed', () => this.safely(() => {
                this.decorations.syncGeometry(window);
                this.tiler.onWindowGeometryChanged(window);
            }),
            'size-changed', () => this.safely(() => {
                this.decorations.syncGeometry(window);
                this.tiler.onWindowGeometryChanged(window);
            }),
            this);
    }

    private onWindowChanged(window: Meta.Window): void {
        // Windows still waiting for their first frame are handled by onWindowCreated.
        if (!this.watched.has(window))
            return;
        this.tiler.syncWindow(window);
        this.decorations.refresh(window);
    }

    private onWindowGone(window: Meta.Window): void {
        window.disconnectObject(this);
        this.watched.delete(window);
        this.decorations.untrackWindow(window);
        this.tiler.untrackWindow(window);
    }

    private onFocusChanged(): void {
        const window = global.display.get_focus_window();
        this.safely(() => {
            this.tiler.onFocusChanged(window);
            this.decorations.setFocused(window);
        });
    }

    private later(delayMs: number, callback: () => void): void {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
            this.timeoutIds.delete(id);
            this.safely(callback);
            return GLib.SOURCE_REMOVE;
        });
        this.timeoutIds.add(id);
    }

    /** Errors never escape into GNOME Shell: they are logged and swallowed (§11). */
    private safely(callback: () => void): void {
        try {
            callback();
        } catch (error) {
            this.logger.error('Event handler failed', error);
        }
    }
}
