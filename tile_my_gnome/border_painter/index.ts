import Cairo from 'cairo';

import type { Gradient } from '../gradient_parser/index.js';

/** Rounding of each window corner, in pixels. */
export interface CornerRadii {
    readonly topLeft: number;
    readonly topRight: number;
    readonly bottomRight: number;
    readonly bottomLeft: number;
}

type CornerScale = readonly [x: number, y: number];

/** Everything needed to paint one border ring. */
export interface BorderShape {
    /** Width of the ring's outer box (window width + 2 × thickness). */
    readonly width: number;
    /** Height of the ring's outer box (window height + 2 × thickness). */
    readonly height: number;
    readonly thickness: number;
    /** Rounding of the inner edge, i.e. of the window's own corners. */
    readonly radii: CornerRadii;
    /** Scale of the window's corners. The ring thickness is in drawing coordinates. */
    readonly cornerScale?: CornerScale;
    readonly gradient: Gradient;
    /** Extra rotation, in degrees, added to the gradient's own angle (animation). */
    readonly angleOffset: number;
}

/**
 * BorderPainter — draws a rounded, gradient-filled ring with Cairo.
 * It depends only on Cairo, so both the shell (St.DrawingArea) and the
 * preferences window (Gtk.DrawingArea) use it to draw the same border.
 */
export class BorderPainter {
    static uniformRadii(radius: number): CornerRadii {
        return { topLeft: radius, topRight: radius, bottomRight: radius, bottomLeft: radius };
    }

    paint(cr: Cairo.Context, shape: BorderShape): void {
        cr.save();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.restore();

        const { width, height, thickness, radii } = shape;
        if (width <= 0 || height <= 0 || thickness <= 0)
            return;

        cr.setSource(this.createPattern(shape));
        cr.setFillRule(Cairo.FillRule.EVEN_ODD);

        this.roundedRectangle(cr, 0, 0, width, height, radii, shape.cornerScale, thickness);
        this.roundedRectangle(cr, thickness, thickness, width - 2 * thickness, height - 2 * thickness, radii, shape.cornerScale);
        cr.fill();
    }

    private createPattern(shape: BorderShape): Cairo.LinearGradient {
        const radians = ((shape.gradient.angle + shape.angleOffset) * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);
        const centerX = shape.width / 2;
        const centerY = shape.height / 2;
        const halfLength = Math.abs(centerX * cos) + Math.abs(centerY * sin);

        const pattern = new Cairo.LinearGradient(
            centerX - cos * halfLength, centerY - sin * halfLength,
            centerX + cos * halfLength, centerY + sin * halfLength);

        const colors = shape.gradient.colors;
        const last = Math.max(1, colors.length - 1);
        colors.forEach((color, index) => {
            pattern.addColorStopRGBA(colors.length === 1 ? 0 : index / last, color.red, color.green, color.blue, color.alpha);
        });
        const only = colors.length === 1 ? colors[0] : undefined;
        if (only)
            pattern.addColorStopRGBA(1, only.red, only.green, only.blue, only.alpha);
        return pattern;
    }

    roundedRectangle(cr: Cairo.Context, x: number, y: number, width: number, height: number, radii: CornerRadii,
        [scaleX, scaleY]: CornerScale = [1, 1], outset = 0): void {
        if (width <= 0 || height <= 0)
            return;
        const limit = Math.min((width / 2 - outset) / scaleX, (height / 2 - outset) / scaleY);
        const corner = (radius: number): CornerScale => {
            const inner = Math.min(radius, limit);
            return inner > 0 ? [inner * scaleX + outset, inner * scaleY + outset] : [0, 0];
        };
        const arc = (cx: number, cy: number, [rx, ry]: CornerScale, start: number): void => {
            if (rx <= 0 || ry <= 0)
                return;
            cr.save();
            cr.translate(cx, cy);
            cr.scale(rx, ry);
            cr.arc(0, 0, 1, start, start + Math.PI / 2);
            cr.restore();
        };
        const tl = corner(radii.topLeft);
        const tr = corner(radii.topRight);
        const br = corner(radii.bottomRight);
        const bl = corner(radii.bottomLeft);
        cr.newSubPath();
        cr.moveTo(x + tl[0], y);
        cr.lineTo(x + width - tr[0], y);
        arc(x + width - tr[0], y + tr[1], tr, -Math.PI / 2);
        cr.lineTo(x + width, y + height - br[1]);
        arc(x + width - br[0], y + height - br[1], br, 0);
        cr.lineTo(x + bl[0], y + height);
        arc(x + bl[0], y + height - bl[1], bl, Math.PI / 2);
        cr.lineTo(x, y + tl[1]);
        arc(x + tl[0], y + tl[1], tl, Math.PI);
        cr.closePath();
    }
}
