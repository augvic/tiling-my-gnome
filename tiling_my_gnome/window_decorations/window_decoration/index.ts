import type Cairo from 'cairo';
import type Meta from 'gi://Meta';
import St from 'gi://St';

import type { BorderPainter, CornerRadii } from '../../border_painter/index.js';
import type { Gradient } from '../../gradient_parser/index.js';

/** What a single window's decoration should look like right now. */
export interface DecorationState {
    readonly visible: boolean;
    readonly gradient: Gradient;
    readonly thickness: number;
    readonly radii: CornerRadii;
    /** 0..1, or null to leave the window's opacity alone. */
    readonly opacity: number | null;
}

interface Strip {
    readonly area: St.DrawingArea;
    x: number;
    y: number;
}

/**
 * WindowDecoration — the border ring of one window. It lives inside the
 * window's own actor, so it follows every move, workspace switch and
 * animation for free. The ring is drawn as four thin strips (top, bottom,
 * left, right) so repainting never touches the window's whole surface.
 */
export class WindowDecoration {
    private readonly container: St.Widget;
    private readonly strips: Strip[];
    private state: DecorationState | null = null;
    private angleOffset = 0;
    private width = 0;
    private height = 0;
    private opacityTouched = false;

    constructor(
        private readonly window: Meta.Window,
        private readonly actor: Meta.WindowActor,
        private readonly painter: BorderPainter,
    ) {
        this.container = new St.Widget({ reactive: false, visible: false });
        this.container.set_pivot_point(0.5, 0.5);
        this.strips = Array.from({ length: 4 }, () => {
            const strip: Strip = { area: new St.DrawingArea({ reactive: false }), x: 0, y: 0 };
            strip.area.connect('repaint', () => this.paint(strip));
            this.container.add_child(strip.area);
            return strip;
        });
        this.actor.add_child(this.container);
        const syncScale = (): void => this.syncScale();
        this.actor.connectObject('notify::scale-x', syncScale, 'notify::scale-y', syncScale, this);
    }

    update(state: DecorationState): void {
        const previous = this.state;
        this.state = state;
        this.container.visible = state.visible;
        this.applyOpacity(state.opacity);
        if (!state.visible)
            return;

        const geometryChanged = this.layout();
        if (geometryChanged || previous === null || previous.gradient !== state.gradient
            || previous.thickness !== state.thickness || !this.sameRadii(previous.radii, state.radii) || !previous.visible)
            this.repaint();
    }

    /** Re-reads the window geometry; called on every move/resize. */
    sync(): void {
        if (this.state?.visible && this.layout())
            this.repaint();
    }

    setAngleOffset(angleOffset: number): void {
        if (this.angleOffset === angleOffset)
            return;
        this.angleOffset = angleOffset;
        if (this.state?.visible)
            this.repaint();
    }

    /** Runs `action` with the ring hidden, so offscreen captures see only the window. */
    whileHidden(action: () => void): void {
        const visible = this.container.visible;
        this.container.visible = false;
        try {
            action();
        } finally {
            this.container.visible = visible;
        }
    }

    destroy(): void {
        this.actor.disconnectObject(this);
        if (this.opacityTouched)
            this.actor.opacity = 255;
        this.container.destroy();
    }

    /** Positions the container and strips; returns whether the ring's size changed. */
    private layout(): boolean {
        if (!this.state)
            return false;
        const thickness = this.state.thickness;
        const frame = this.window.get_frame_rect();
        const buffer = this.window.get_buffer_rect();
        const width = frame.width + 2 * thickness;
        const height = frame.height + 2 * thickness;
        this.container.set_position(frame.x - buffer.x - thickness, frame.y - buffer.y - thickness);
        this.container.set_size(width, height);

        const changed = width !== this.width || height !== this.height;
        this.width = width;
        this.height = height;
        this.syncScale();

        // Corners belong to the top/bottom strips, so they are radius-tall.
        const radii = this.state.radii;
        const largest = Math.max(radii.topLeft, radii.topRight, radii.bottomRight, radii.bottomLeft);
        const band = Math.min(Math.ceil(thickness + largest), Math.floor(height / 2));
        const middle = Math.max(0, height - 2 * band);
        const boxes: [number, number, number, number][] = [
            [0, 0, width, band],
            [0, height - band, width, band],
            [0, band, Math.min(band, width), middle],
            [Math.max(0, width - band), band, Math.min(band, width), middle],
        ];
        boxes.forEach(([x, y, w, h], index) => {
            const strip = this.strips[index];
            if (!strip)
                return;
            strip.x = x;
            strip.y = y;
            strip.area.set_position(x, y);
            strip.area.set_size(w, h);
            strip.area.visible = w > 0 && h > 0;
        });
        return changed;
    }

    private repaint(): void {
        for (const strip of this.strips)
            strip.area.queue_repaint();
    }

    private syncScale(): void {
        if (!this.state?.visible || this.width <= 0 || this.height <= 0)
            return;
        // Keep the outer ring the same distance from the animated frame at every scale.
        const padding = 2 * this.state.thickness;
        const scaleX = this.actor.scale_x;
        const scaleY = this.actor.scale_y;
        this.container.set_scale(
            scaleX > 0 ? 1 + padding * (1 / scaleX - 1) / this.width : 1,
            scaleY > 0 ? 1 + padding * (1 / scaleY - 1) / this.height : 1);
    }

    private paint(strip: Strip): void {
        if (!this.state)
            return;
        // St declares the GI cairo binding; at runtime this is GJS's own Cairo.Context.
        const cr = strip.area.get_context() as unknown as Cairo.Context;
        cr.translate(-strip.x, -strip.y);
        this.painter.paint(cr, {
            width: this.width,
            height: this.height,
            thickness: this.state.thickness,
            radii: this.state.radii,
            gradient: this.state.gradient,
            angleOffset: this.angleOffset,
        });
        cr.$dispose();
    }

    private sameRadii(a: CornerRadii, b: CornerRadii): boolean {
        return a.topLeft === b.topLeft && a.topRight === b.topRight
            && a.bottomRight === b.bottomRight && a.bottomLeft === b.bottomLeft;
    }

    private applyOpacity(opacity: number | null): void {
        if (opacity === null) {
            if (this.opacityTouched) {
                this.actor.opacity = 255;
                this.opacityTouched = false;
            }
            return;
        }
        this.actor.opacity = Math.round(opacity * 255);
        this.opacityTouched = true;
    }
}
