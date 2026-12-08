import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';

import { BorderPainter } from '../border_painter/index.js';
import type { CornerRadii } from '../border_painter/index.js';
import type { Configuration, TilingConfiguration } from '../configuration/index.js';
import type { Logger } from '../logger/index.js';
import type { BorderVisibilityPolicy, RevealGate } from '../tiler/index.js';
import type { WindowFilter } from '../window_filter/index.js';
import type { CornerDetector, DetectedRadii } from './corner_detector/index.js';
import type { GradientAnimator } from './gradient_animator/index.js';
import { WindowDecoration } from './window_decoration/index.js';
import type { CornerShape } from './window_decoration/index.js';

/** Wait after a window stops resizing before reading its corners again. */
const DETECT_DELAY_MS = 400;
/** A new window is read almost immediately (it may still be invisible: the capture handles that). */
const FIRST_DETECT_DELAY_MS = 30;
/** An app that has not drawn anything yet gives no corners: try again a few times. */
const BLANK_RETRY_MS = 150;
const BLANK_RETRIES = 5;
/** Slow starters (Electron, browsers) draw their real frame later: look again. */
const DETECT_RECHECK_MS = 2500;

/**
 * WindowDecorations — gives every application window its border and
 * opacity: active gradient for the focused one, inactive for the rest,
 * and keeps the focused gradient spinning while animation is on. The
 * border's corners follow each window's own rounding (auto-detected), or
 * every window is reshaped to one configured rounding and the border with it.
 */
export class WindowDecorations implements RevealGate {
    private readonly decorations = new Map<Meta.Window, WindowDecoration>();
    private readonly detected = new Map<Meta.Window, DetectedRadii>();
    private readonly detectedSize = new Map<Meta.Window, string>();
    private readonly detectTimers = new Map<Meta.Window, number>();
    private readonly recheckTimers = new Set<number>();
    private readonly blankAttempts = new Map<Meta.Window, number>();
    private focused: Meta.Window | null = null;

    constructor(
        private readonly configuration: Configuration,
        private readonly filter: WindowFilter,
        private readonly policy: BorderVisibilityPolicy,
        private readonly painter: BorderPainter,
        private readonly cornerDetector: CornerDetector,
        private readonly animator: GradientAnimator,
        private readonly logger: Logger,
    ) {}

    trackWindow(window: Meta.Window): void {
        if (this.decorations.has(window) || !this.filter.isManageable(window))
            return;
        const actor = window.get_compositor_private() as Meta.WindowActor | null;
        if (!actor)
            return;
        try {
            this.decorations.set(window, new WindowDecoration(window, actor, this.painter));
            this.scheduleDetection(window, FIRST_DETECT_DELAY_MS);
            this.refresh(window);
            this.detectLater(window, DETECT_RECHECK_MS);
            // Focus often lands before the first frame, i.e. before this decoration existed.
            if (window === this.focused)
                this.updateAnimation();
        } catch (error) {
            this.logger.error('Could not decorate window', error);
        }
    }

    untrackWindow(window: Meta.Window): void {
        this.cancelDetection(window);
        this.detected.delete(window);
        this.detectedSize.delete(window);
        this.blankAttempts.delete(window);
        this.decorations.get(window)?.destroy();
        this.decorations.delete(window);
        if (this.focused === window) {
            this.focused = null;
            this.updateAnimation();
        }
    }

    setFocused(window: Meta.Window | null): void {
        const previous = this.focused;
        this.focused = window;
        if (previous)
            this.decorations.get(previous)?.setAngleOffset(0);
        this.refreshAll();
        this.updateAnimation();
    }

    /**
     * Reveal gate: a new window may appear once its ring can be drawn with
     * the right corners (or when it will not get a ring at all).
     */
    isReadyToReveal(window: Meta.Window): boolean {
        const config = this.configuration.current;
        // A reshaped window needs its own corners read first, to fill them in.
        if (!config.borderRadiusAuto && this.decorations.has(window))
            return this.detected.has(window);
        if (!config.borderEnabled || !config.borderRadiusAuto || !this.decorations.has(window))
            return true;
        if (!this.policy.isTiled(window) && !config.borderOnFloating)
            return true;
        return this.detected.has(window);
    }

    syncGeometry(window: Meta.Window): void {
        this.decorations.get(window)?.sync();
        const frame = window.get_frame_rect();
        if (this.detectedSize.get(window) !== `${frame.width}x${frame.height}`) {
            // A window still waiting to appear (or never read) is read quickly, so its
            // ring is ready, with the right corners, the moment it shows up.
            const urgent = this.policy.isRevealPending(window) || !this.detected.has(window);
            this.scheduleDetection(window, urgent ? FIRST_DETECT_DELAY_MS * 2 : DETECT_DELAY_MS);
        }
    }

    refresh(window: Meta.Window): void {
        const decoration = this.decorations.get(window);
        if (!decoration)
            return;
        const config = this.configuration.current;
        const active = window === this.focused;
        const tiled = this.policy.isTiled(window);
        // In automatic mode the ring waits for the corners, so it never shows square first.
        const cornersKnown = !config.borderRadiusAuto || this.detected.has(window);
        if (!cornersKnown && !this.detectTimers.has(window))
            this.scheduleDetection(window, FIRST_DETECT_DELAY_MS);
        const framed = !window.minimized && !window.is_fullscreen() && !window.is_maximized();
        const visible = config.borderEnabled
            && cornersKnown
            && framed
            && (tiled || config.borderOnFloating)
            && !this.policy.isBorderHidden(window);

        decoration.update({
            visible,
            gradient: active ? config.activeBorder : config.inactiveBorder,
            thickness: config.borderSize,
            radii: this.radiiFor(window, config),
            // While a new window waits to be revealed, its opacity belongs to the reveal animation.
            opacity: this.policy.isRevealPending(window) ? null : this.opacityFor(config, active),
            shape: framed ? this.shapeFor(window, config) : null,
        });
    }

    refreshAll(): void {
        for (const window of this.decorations.keys())
            this.refresh(window);
    }

    applyConfiguration(_config: TilingConfiguration, key: string): void {
        if (key === 'border-radius-auto') {
            for (const window of this.decorations.keys())
                this.scheduleDetection(window);
        }
        this.refreshAll();
        this.updateAnimation();
    }

    destroy(): void {
        this.animator.stop();
        for (const id of this.detectTimers.values())
            GLib.source_remove(id);
        this.detectTimers.clear();
        for (const id of this.recheckTimers)
            GLib.source_remove(id);
        this.recheckTimers.clear();
        this.detected.clear();
        this.detectedSize.clear();
        this.blankAttempts.clear();
        for (const decoration of this.decorations.values())
            decoration.destroy();
        this.decorations.clear();
        this.focused = null;
    }

    /**
     * Automatic mode: detected corners, square where unknown (a square ring
     * never lets a window corner stick out). Manual mode: the configured radius.
     */
    private radiiFor(window: Meta.Window, config: TilingConfiguration): CornerRadii {
        if (!config.borderRadiusAuto)
            return BorderPainter.uniformRadii(config.borderRadius);
        const fallback = BorderPainter.uniformRadii(0);
        const detected = this.detected.get(window);
        if (!detected)
            return fallback;
        return {
            topLeft: detected.topLeft ?? fallback.topLeft,
            topRight: detected.topRight ?? fallback.topRight,
            bottomRight: detected.bottomRight ?? fallback.bottomRight,
            bottomLeft: detected.bottomLeft ?? fallback.bottomLeft,
        };
    }

    /**
     * Manual mode reshapes the window itself to the configured rounding; the
     * app's own corners (square where unknown) say where to fill in.
     */
    private shapeFor(window: Meta.Window, config: TilingConfiguration): CornerShape | null {
        if (config.borderRadiusAuto)
            return null;
        const detected = this.detected.get(window);
        return {
            radius: config.borderRadius,
            appRadii: {
                topLeft: detected?.topLeft ?? 0,
                topRight: detected?.topRight ?? 0,
                bottomRight: detected?.bottomRight ?? 0,
                bottomLeft: detected?.bottomLeft ?? 0,
            },
        };
    }

    /** Corners are read in both modes: they shape the border, or say what to fill in. */
    private scheduleDetection(window: Meta.Window, delayMs = DETECT_DELAY_MS): void {
        this.cancelDetection(window);
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, delayMs, () => {
            this.detectTimers.delete(window);
            this.detectCorners(window);
            return GLib.SOURCE_REMOVE;
        });
        this.detectTimers.set(window, id);
    }

    private detectLater(window: Meta.Window, delayMs: number): void {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, delayMs, () => {
            this.recheckTimers.delete(id);
            if (this.decorations.has(window))
                this.detectCorners(window);
            return GLib.SOURCE_REMOVE;
        });
        this.recheckTimers.add(id);
    }

    private cancelDetection(window: Meta.Window): void {
        const id = this.detectTimers.get(window);
        if (id !== undefined)
            GLib.source_remove(id);
        this.detectTimers.delete(window);
    }

    private detectCorners(window: Meta.Window): void {
        const actor = window.get_compositor_private() as Meta.WindowActor | null;
        if (!actor || !this.decorations.has(window) || window.minimized || window.is_fullscreen() || window.is_maximized())
            return;
        const decoration = this.decorations.get(window);
        const frame = window.get_frame_rect();
        const size = `${frame.width}x${frame.height}`;
        try {
            // The ring itself paints into the window's corner area: read the corners without it.
            decoration?.whileHidden(() => this.cornerDetector.detect(window, actor, radii => {
                if (!this.decorations.has(window))
                    return;
                const previous = this.detected.get(window);
                const blank = radii.topLeft === null && radii.topRight === null
                    && radii.bottomRight === null && radii.bottomLeft === null;
                const attempts = this.blankAttempts.get(window) ?? 0;
                if (blank && !previous && attempts < BLANK_RETRIES) {
                    this.blankAttempts.set(window, attempts + 1);
                    this.scheduleDetection(window, BLANK_RETRY_MS);
                    return;
                }
                this.blankAttempts.delete(window);
                // An unreadable sample can occur mid-transition. Keep the last
                // known radius for that corner, including a valid square corner.
                this.detected.set(window, previous ? {
                    topLeft: radii.topLeft ?? previous.topLeft,
                    topRight: radii.topRight ?? previous.topRight,
                    bottomRight: radii.bottomRight ?? previous.bottomRight,
                    bottomLeft: radii.bottomLeft ?? previous.bottomLeft,
                } : radii);
                this.detectedSize.set(window, size);
                this.refresh(window);
            }));
        } catch (error) {
            this.logger.error('Corner detection failed', error);
        }
    }

    private opacityFor(config: TilingConfiguration, active: boolean): number | null {
        if (config.activeOpacity >= 1 && config.inactiveOpacity >= 1)
            return null;
        return active ? config.activeOpacity : config.inactiveOpacity;
    }

    private updateAnimation(): void {
        const config = this.configuration.current;
        const focused = this.focused ? this.decorations.get(this.focused) : undefined;
        const animate = config.borderEnabled && config.borderAnimation
            && config.activeBorder.colors.length > 1 && focused !== undefined;
        if (!animate) {
            this.animator.stop();
            focused?.setAngleOffset(0);
            return;
        }
        this.animator.start(config.borderAnimationSpeed, angle => {
            const current = this.focused ? this.decorations.get(this.focused) : undefined;
            current?.setAngleOffset(angle);
        });
    }
}

export { CornerDetector } from './corner_detector/index.js';
export { GradientAnimator } from './gradient_animator/index.js';
