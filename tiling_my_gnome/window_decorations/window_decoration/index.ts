import type Cairo from 'cairo';
import type Meta from 'gi://Meta';
import St from 'gi://St';

import type { BorderPainter, CornerRadii } from '../../border_painter/index.js';
import type { Gradient } from '../../gradient_parser/index.js';
import { CornerMask } from './corner_mask/index.js';
import type { CornerShape } from './corner_mask/index.js';

/** What a single window's decoration should look like right now. */
export interface DecorationState {
    readonly visible: boolean;
    readonly gradient: Gradient;
    readonly thickness: number;
    readonly radii: CornerRadii;
    /** 0..1, or null to leave the window's opacity alone. */
    readonly opacity: number | null;
    /** Corners the window itself is reshaped to, or null to keep the app's own. */
    readonly shape: CornerShape | null;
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
    private readonly mask: CornerMask;
    private state: DecorationState | null = null;
    private angleOffset = 0;
    private width = 0;
    private height = 0;
    private scaleX = 1;
    private scaleY = 1;
    private opacityTouched = false;

    constructor(
        private readonly window: Meta.Window,
        private readonly actor: Meta.WindowActor,
        private readonly painter: BorderPainter,
    ) {
        // Before the ring is added: the mask finds the app's surface as the first child.
        this.mask = new CornerMask(window, actor);
        this.container = new St.Widget({ reactive: false, visible: false });
        this.strips = Array.from({ length: 4 }, () => {
            const strip: Strip = { area: new St.DrawingArea({ reactive: false }), x: 0, y: 0 };
            strip.area.connect('repaint', () => this.paint(strip));
            this.container.add_child(strip.area);
            return strip;
        });
        this.actor.add_child(this.container);
        const syncScale = (): void => {
            if (this.actor.scale_x !== this.scaleX || this.actor.scale_y !== this.scaleY)
                this.sync();
        };
        this.actor.connectObject('notify::scale-x', syncScale, 'notify::scale-y', syncScale, this);
    }

    update(state: DecorationState): void {
        const previous = this.state;
        this.state = state;
        this.container.visible = state.visible;
        this.applyOpacity(state.opacity);
        this.mask.update(state.shape);
        if (!state.visible)
            return;

        const geometryChanged = this.layout();
        if (geometryChanged || previous === null || previous.gradient !== state.gradient
            || previous.thickness !== state.thickness || !this.sameRadii(previous.radii, state.radii) || !previous.visible)
            this.repaint();
    }

    /** Re-reads the window geometry; called on every move/resize. */
    sync(): void {
        this.mask.sync();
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

    /** Runs `action` with the ring hidden and the app's own corners, so offscreen captures see only the window. */
    whileHidden(action: () => void): void {
        const visible = this.container.visible;
        this.container.visible = false;
        try {
            this.mask.whileOff(action);
        } finally {
            this.container.visible = visible;
        }
    }

    destroy(): void {
        this.actor.disconnectObject(this);
        if (this.opacityTouched)
            this.actor.opacity = 255;
        this.mask.destroy();
        this.container.destroy();
    }

    /** Positions the container and strips; returns whether the ring's size changed. */
    private layout(): boolean {
        if (!this.state)
            return false;
        const thickness = this.state.thickness;
        const frame = this.window.get_frame_rect();
        const buffer = this.window.get_buffer_rect();
        const scaleX = this.actor.scale_x > 0 ? this.actor.scale_x : 1;
        const scaleY = this.actor.scale_y > 0 ? this.actor.scale_y : 1;
        const width = frame.width * scaleX + 2 * thickness;
        const height = frame.height * scaleY + 2 * thickness;
        // Inherit the window's movement and opacity, while drawing the ring in screen pixels.
        this.container.set_position(frame.x - buffer.x - thickness / scaleX, frame.y - buffer.y - thickness / scaleY);
        this.container.set_size(width, height);
        this.container.set_scale(1 / scaleX, 1 / scaleY);

        const changed = width !== this.width || height !== this.height || scaleX !== this.scaleX || scaleY !== this.scaleY;
        this.width = width;
        this.height = height;
        this.scaleX = scaleX;
        this.scaleY = scaleY;

        // Corners belong to the top/bottom strips, so they are radius-tall.
        const radii = this.state.radii;
        const largest = Math.min(Math.max(radii.topLeft, radii.topRight, radii.bottomRight, radii.bottomLeft),
            frame.width / 2, frame.height / 2);
        // Drawing areas round their surface sizes to whole pixels. Tile the strips on that grid.
        const surfaceWidth = Math.ceil(width);
        const surfaceHeight = Math.ceil(height);
        const band = Math.min(Math.ceil(thickness + largest * scaleY), Math.floor(surfaceHeight / 2));
        const bottom = Math.max(band, Math.floor(height - band));
        const side = Math.min(Math.floor(surfaceWidth / 2), Math.ceil(thickness + largest * scaleX));
        const right = Math.max(side, Math.floor(width - side));
        const boxes: [number, number, number, number][] = [
            [0, 0, surfaceWidth, band],
            [0, bottom, surfaceWidth, surfaceHeight - bottom],
            [0, band, side, bottom - band],
            [right, band, surfaceWidth - right, bottom - band],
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
            cornerScale: [this.scaleX, this.scaleY],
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

export { CornerMask } from './corner_mask/index.js';
export type { CornerShape } from './corner_mask/index.js';
