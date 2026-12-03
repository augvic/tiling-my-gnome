import Cairo from 'cairo';

import type { Gradient } from '../gradient_parser/index.js';

/** Rounding of each window corner, in pixels. */
export interface CornerRadii {
    readonly topLeft: number;
    readonly topRight: number;
    readonly bottomRight: number;
    readonly bottomLeft: number;
}

/** Everything needed to paint one border ring. */
export interface BorderShape {
    /** Width of the ring's outer box (window width + 2 × thickness). */
    readonly width: number;
    /** Height of the ring's outer box (window height + 2 × thickness). */
    readonly height: number;
    readonly thickness: number;
    /** Rounding of the inner edge, i.e. of the window's own corners. */
    readonly radii: CornerRadii;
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

        const grow = (radius: number): number => (radius > 0 ? radius + thickness : 0);
        this.roundedRectangle(cr, 0, 0, width, height, {
            topLeft: grow(radii.topLeft),
            topRight: grow(radii.topRight),
            bottomRight: grow(radii.bottomRight),
            bottomLeft: grow(radii.bottomLeft),
        });
        this.roundedRectangle(cr, thickness, thickness, width - 2 * thickness, height - 2 * thickness, radii);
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

    roundedRectangle(cr: Cairo.Context, x: number, y: number, width: number, height: number, radii: CornerRadii): void {
        if (width <= 0 || height <= 0)
            return;
        const limit = (radius: number): number => Math.max(0, Math.min(radius, width / 2, height / 2));
        const tl = limit(radii.topLeft);
        const tr = limit(radii.topRight);
        const br = limit(radii.bottomRight);
        const bl = limit(radii.bottomLeft);
        cr.newSubPath();
        cr.moveTo(x + tl, y);
        cr.lineTo(x + width - tr, y);
        if (tr > 0)
            cr.arc(x + width - tr, y + tr, tr, -Math.PI / 2, 0);
        cr.lineTo(x + width, y + height - br);
        if (br > 0)
            cr.arc(x + width - br, y + height - br, br, 0, Math.PI / 2);
        cr.lineTo(x + bl, y + height);
        if (bl > 0)
            cr.arc(x + bl, y + height - bl, bl, Math.PI / 2, Math.PI);
        cr.lineTo(x, y + tl);
        if (tl > 0)
            cr.arc(x + tl, y + tl, tl, Math.PI, (3 * Math.PI) / 2);
        cr.closePath();
    }
}
