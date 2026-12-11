import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';

import type { InjectionManager } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type { Configuration } from '../../../configuration/index.js';
import type { WindowCapture } from '../../../window_capture/index.js';
import type { Rect } from '../../layouts/index.js';

/** Safety net: no window ever stays invisible longer than this. */
const MAX_HIDDEN_MS = 1200;
/** The window grows from this scale while fading in. */
const START_SCALE = 0.8;
/** Sample taken this far inside the bottom-right corner (clear of rounded corners). */
const PROBE_INSET = 32;
const PROBE_SIZE = 8;
/** Mean alpha above which the app has really drawn there. */
const DRAWN_ALPHA = 64;
const PROBE_RETRY_MS = 50;
/** Apps (Electron) often resize themselves right after their first frame: wait until still. */
const QUIET_MS = 120;
const GATE_RETRY_MS = 30;

export type RevealListener = (window: Meta.Window) => void;

/** GNOME's (internal) gate deciding whether a window effect is animated. */
interface AnimationGate {
    _shouldAnimateActor(actor: Clutter.Actor, types: Meta.WindowType[]): boolean;
}

/** Something else that must be ready before a window may show (its border, for instance). */
export interface RevealGate {
    isReadyToReveal(window: Meta.Window): boolean;
}

interface Pending {
    readonly timeoutId: number;
    target: Rect | null;
    /** Floating windows: no tile to reach, any position will do. */
    anywhere: boolean;
    probing: boolean;
    retryId: number;
    /** Monotonic µs of the last position/size change. */
    lastChange: number;
    fitBeforeShow?: ((startScale: number) => void) | undefined;
}

/**
 * WindowReveal — the opening animation of new windows. GNOME would
 * animate a new window at the size the app asked for, and the layout
 * would then stretch it into its tile. Instead the window is kept
 * invisible until (1) it has its tile's geometry (floating windows: any),
 * (2) it has stopped moving for a moment (apps often resize themselves
 * once more), (3) the app has actually drawn at that size (its
 * bottom-right corner is painted) and (4) the gate (its border) is ready,
 * and only then pops in — complete, in place, with its border.
 */
export class WindowReveal {
    private readonly pending = new Map<Meta.Window, Pending>();
    private readonly listeners: RevealListener[] = [];

    private gateInstalled = false;
    private gate: RevealGate | null = null;

    constructor(
        private readonly configuration: Configuration,
        private readonly capture: WindowCapture,
        private readonly injections: InjectionManager,
    ) {}

    /**
     * While a window waits to be revealed GNOME must not animate it at all:
     * not the opening, and not the maximize/unmaximize that apps opening
     * maximized go through (that one used to "use up" a single skip and let
     * GNOME's own opening animation show the window too early).
     */
    enable(): void {
        const gate = Main.wm as unknown as Partial<AnimationGate>;
        if (typeof gate._shouldAnimateActor !== 'function')
            return;
        const isHiddenActor = (actor: Clutter.Actor): boolean =>
            [...this.pending.keys()].some(window => window.get_compositor_private() === actor);
        this.injections.overrideMethod(Main.wm as unknown as AnimationGate, '_shouldAnimateActor', original =>
            function (this: AnimationGate, actor: Clutter.Actor, types: Meta.WindowType[]): boolean {
                if (isHiddenActor(actor))
                    return false;
                return original.call(this, actor, types);
            });
        this.gateInstalled = true;
    }

    /** Windows also wait for `gate` (e.g. their border's corners) before showing. */
    setGate(gate: RevealGate): void {
        this.gate = gate;
    }

    onRevealed(listener: RevealListener): void {
        this.listeners.push(listener);
    }

    /** Call when the window is created, before GNOME maps (and animates) it. */
    hide(window: Meta.Window): void {
        const actor = this.actorOf(window);
        if (!actor || this.pending.has(window))
            return;
        if (!this.gateInstalled)
            Main.wm.skipNextEffect(actor);
        actor.opacity = 0;
        const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, MAX_HIDDEN_MS, () => {
            this.show(window);
            return GLib.SOURCE_REMOVE;
        });
        this.pending.set(window, { timeoutId, target: null, anywhere: false, probing: false, retryId: 0, lastChange: GLib.get_monotonic_time() });
        const moved = (): void => {
            const entry = this.pending.get(window);
            if (entry)
                entry.lastChange = GLib.get_monotonic_time();
            this.check(window);
        };
        window.connectObject('position-changed', moved, 'size-changed', moved, this);
        // Every new frame from the app may be the one drawn at the tile's size.
        actor.connectObject('damaged', () => this.check(window), this);
    }

    isHidden(window: Meta.Window): boolean {
        return this.pending.has(window);
    }

    /** The layout decided where the hidden window goes; reveal it once it is there. */
    expect(window: Meta.Window, target: Rect, fitBeforeShow?: (startScale: number) => void): void {
        const entry = this.pending.get(window);
        if (!entry)
            return;
        entry.target = target;
        entry.fitBeforeShow = fitBeforeShow;
        this.check(window);
    }

    /** The window does not go into the layout: reveal it where it is, once ready. */
    expectAnywhere(window: Meta.Window): void {
        const entry = this.pending.get(window);
        if (!entry)
            return;
        entry.anywhere = true;
        entry.target = null;
        entry.fitBeforeShow = undefined;
        this.check(window);
    }

    /** Pops the window in where it is now. */
    show(window: Meta.Window): void {
        const entry = this.pending.get(window);
        if (!entry)
            return;
        this.release(window, entry);
        const actor = this.actorOf(window);
        if (!actor)
            return;

        const animate = this.configuration.current.animationsEnabled;
        entry.fitBeforeShow?.(animate ? START_SCALE : 1);
        if (!animate) {
            actor.opacity = 255;
            this.notify(window);
            return;
        }
        const easing = {
            duration: this.configuration.current.animationDuration,
            mode: Clutter.AnimationMode.EASE_OUT_QUINT,
        };
        if (!entry.fitBeforeShow) {
            const frame = window.get_frame_rect();
            const buffer = window.get_buffer_rect();
            actor.set_pivot_point(
                buffer.width > 0 ? (frame.x + frame.width / 2 - buffer.x) / buffer.width : 0.5,
                buffer.height > 0 ? (frame.y + frame.height / 2 - buffer.y) / buffer.height : 0.5);
            actor.set_scale(START_SCALE, START_SCALE);
            // A resize can take over the scale while the window is still fading in.
            const scaleEasing = { ...easing, mode: Clutter.AnimationMode.EASE_IN_OUT_CUBIC };
            actor.ease_property('scale-y', 1, scaleEasing);
            actor.ease_property('scale-x', 1, {
                ...scaleEasing,
                onComplete: () => actor.set_pivot_point(0, 0),
            });
        }
        actor.ease({
            ...easing,
            opacity: 255,
            onStopped: () => {
                actor.opacity = 255;
                this.notify(window);
            },
        });
    }

    /** Reveals without the pop-in: a full-screen window growing from the middle would look broken. */
    private showInstantly(window: Meta.Window, entry: Pending, actor: Meta.WindowActor): void {
        this.release(window, entry);
        actor.opacity = 255;
        this.notify(window);
    }

    forget(window: Meta.Window): void {
        const entry = this.pending.get(window);
        if (entry)
            this.release(window, entry);
    }

    /** Never leave anything invisible behind. */
    destroy(): void {
        for (const [window, entry] of [...this.pending]) {
            this.release(window, entry);
            const actor = this.actorOf(window);
            if (actor)
                actor.opacity = 255;
        }
        this.listeners.length = 0;
        this.injections.clear();
        this.gateInstalled = false;
    }

    private check(window: Meta.Window): void {
        const entry = this.pending.get(window);
        const actor = this.actorOf(window);
        if (!entry || !actor)
            return;
        // Full-screen windows never sit in a tile, so there is nothing to wait for: show them at once.
        if (window.is_fullscreen()) {
            this.showInstantly(window, entry, actor);
            return;
        }
        if ((!entry.target && !entry.anywhere) || entry.probing)
            return;
        const frame = window.get_frame_rect();
        const target = entry.target;
        const there = !target || (Math.abs(frame.x - target.x) <= 1 && Math.abs(frame.y - target.y) <= 1
            && Math.abs(frame.width - target.width) <= 1 && Math.abs(frame.height - target.height) <= 1);
        if (!there || frame.width <= 0 || frame.height <= 0)
            return;

        // Still settling (the app may resize itself once more): look again when it is quiet.
        const quietFor = (GLib.get_monotonic_time() - entry.lastChange) / 1000;
        if (quietFor < QUIET_MS) {
            this.retryLater(window, entry, QUIET_MS - quietFor + 1);
            return;
        }

        // In place; but has the app drawn at this size yet? Look at the far corner.
        entry.probing = true;
        const lastChange = entry.lastChange;
        const probe = {
            x: frame.x + frame.width - PROBE_INSET,
            y: frame.y + frame.height - PROBE_INSET,
            width: PROBE_SIZE,
            height: PROBE_SIZE,
        };
        this.capture.capture(actor, probe, pixbuf => {
            if (this.pending.get(window) !== entry)
                return;
            entry.probing = false;
            if (entry.target !== target || entry.lastChange !== lastChange) {
                this.check(window);
                return;
            }
            if (pixbuf && this.capture.averageAlpha(pixbuf) >= DRAWN_ALPHA) {
                // Drawn and in place; show it together with its border, never before.
                if (this.gate && !this.gate.isReadyToReveal(window))
                    this.retryLater(window, entry, GATE_RETRY_MS);
                else
                    this.show(window);
                return;
            }
            // Not drawn yet (or the actor had not caught up with the new geometry, which
            // makes the capture fail): the next frame from the app, or this retry, looks again.
            this.retryLater(window, entry, PROBE_RETRY_MS);
        });
    }

    private retryLater(window: Meta.Window, entry: Pending, delayMs: number): void {
        if (entry.retryId)
            return;
        entry.retryId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(1, Math.round(delayMs)), () => {
            entry.retryId = 0;
            this.check(window);
            return GLib.SOURCE_REMOVE;
        });
    }

    private release(window: Meta.Window, entry: Pending): void {
        GLib.source_remove(entry.timeoutId);
        if (entry.retryId)
            GLib.source_remove(entry.retryId);
        this.pending.delete(window);
        window.disconnectObject(this);
        this.actorOf(window)?.disconnectObject(this);
    }

    private notify(window: Meta.Window): void {
        for (const listener of this.listeners)
            listener(window);
    }

    private actorOf(window: Meta.Window): Meta.WindowActor | null {
        return window.get_compositor_private() as Meta.WindowActor | null;
    }
}
