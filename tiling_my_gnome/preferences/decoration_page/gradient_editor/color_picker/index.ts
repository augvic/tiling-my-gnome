import type Cairo from 'cairo';
import Gtk from 'gi://Gtk';

import { _ } from '../../../../translator/index.js';

import type { GradientParser, Rgba } from '../../../../gradient_parser/index.js';

/** A color as hue (0..360), saturation, value and alpha (0..1). */
interface Hsva {
    readonly hue: number;
    readonly saturation: number;
    readonly value: number;
    readonly alpha: number;
}

const FIELD_WIDTH = 260;
const FIELD_HEIGHT = 170;
const STRIP_HEIGHT = 16;
const SWATCH_SIZE = 26;
const MARKER_RADIUS = 6;
const PALETTE = [
    '#33ccff', '#00ff99', '#1a5fb4', '#89b4fa', '#cba6f7', '#f5c2e7',
    '#f38ba8', '#ff0080', '#fab387', '#ff8800', '#f9e2af', '#a6e3a1',
    '#ffffff', '#cdd6f4', '#9399b2', '#595959', '#313244', '#000000',
] as const;

export type ColorListener = (color: Rgba) => void;

/**
 * ColorPicker — a color button whose popover holds the whole editor
 * (saturation/value field, hue, transparency, hex and a quick palette).
 * A popover sizes itself to its content, so nothing is ever cut off.
 */
export class ColorPicker {
    constructor(private readonly parser: GradientParser) {}

    create(initial: Rgba, title: string, onChange: ColorListener): Gtk.MenuButton {
        let hsva = this.toHsva(initial);
        const current = (): Rgba => this.toRgba(hsva);

        const swatch = new Gtk.DrawingArea({ content_width: SWATCH_SIZE, content_height: SWATCH_SIZE });
        swatch.set_draw_func((_area, context, width, height) => this.paint(context, cr => {
            this.roundedRect(cr, 0.5, 0.5, width - 1, height - 1, 6);
            cr.clip();
            this.checkerboard(cr, width, height);
            this.setColor(cr, current());
            cr.paint();
        }));

        const button = new Gtk.MenuButton({
            child: swatch,
            valign: Gtk.Align.CENTER,
            tooltip_text: title,
            always_show_arrow: false,
        });

        const content = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 10,
            margin_top: 12, margin_bottom: 12, margin_start: 12, margin_end: 12,
        });
        const popover = new Gtk.Popover({ child: content });
        button.set_popover(popover);

        // Saturation (x) / value (y) field.
        const field = new Gtk.DrawingArea({ content_width: FIELD_WIDTH, content_height: FIELD_HEIGHT });
        field.set_draw_func((_area, context, width, height) => this.paint(context, cr => {
            this.roundedRect(cr, 0, 0, width, height, 8);
            cr.clip();
            this.setColor(cr, this.toRgba({ hue: hsva.hue, saturation: 1, value: 1, alpha: 1 }));
            cr.paint();
            this.horizontalFade(cr, width, height);
            this.verticalFade(cr, width, height);
            this.marker(cr, hsva.saturation * width, (1 - hsva.value) * height);
        }));

        // Hue strip.
        const hueStrip = new Gtk.DrawingArea({ content_width: FIELD_WIDTH, content_height: STRIP_HEIGHT });
        hueStrip.set_draw_func((_area, context, width, height) => this.paint(context, cr => {
            this.roundedRect(cr, 0, 0, width, height, height / 2);
            cr.clip();
            for (let x = 0; x < width; x++) {
                this.setColor(cr, this.toRgba({ hue: (x / width) * 360, saturation: 1, value: 1, alpha: 1 }));
                cr.rectangle(x, 0, 1.5, height);
                cr.fill();
            }
            cr.resetClip();
            this.marker(cr, (hsva.hue / 360) * width, height / 2);
        }));

        // Transparency strip.
        const alphaStrip = new Gtk.DrawingArea({ content_width: FIELD_WIDTH, content_height: STRIP_HEIGHT });
        alphaStrip.set_draw_func((_area, context, width, height) => this.paint(context, cr => {
            this.roundedRect(cr, 0, 0, width, height, height / 2);
            cr.clip();
            this.checkerboard(cr, width, height);
            const opaque = this.toRgba({ ...hsva, alpha: 1 });
            for (let x = 0; x < width; x++) {
                this.setColor(cr, { ...opaque, alpha: x / width });
                cr.rectangle(x, 0, 1.5, height);
                cr.fill();
            }
            cr.resetClip();
            this.marker(cr, hsva.alpha * width, height / 2);
        }));

        // Hex entry.
        const hexEntry = new Gtk.Entry({
            hexpand: true,
            max_length: 9,
            placeholder_text: '#rrggbbaa',
            tooltip_text: _('Hexadecimal: #rrggbb or #rrggbbaa (Enter to apply)'),
        });
        hexEntry.add_css_class('monospace');

        const refresh = (fromEntry: boolean): void => {
            field.queue_draw();
            hueStrip.queue_draw();
            alphaStrip.queue_draw();
            swatch.queue_draw();
            if (!fromEntry)
                hexEntry.set_text(`#${this.parser.toHex(current())}`);
            onChange(current());
        };
        hexEntry.set_text(`#${this.parser.toHex(current())}`);

        const applyHex = (): void => {
            try {
                hsva = this.toHsva(this.parser.parse(hexEntry.get_text().trim()).colors[0] ?? current());
                hexEntry.remove_css_class('error');
                refresh(true);
            } catch {
                hexEntry.add_css_class('error');
            }
        };
        hexEntry.connect('activate', applyHex);

        this.draggable(field, (x, y, width, height) => {
            hsva = { ...hsva, saturation: this.clamp(x / width), value: 1 - this.clamp(y / height) };
            refresh(false);
        });
        this.draggable(hueStrip, (x, _y, width) => {
            hsva = { ...hsva, hue: this.clamp(x / width) * 360 };
            refresh(false);
        });
        this.draggable(alphaStrip, (x, _y, width) => {
            hsva = { ...hsva, alpha: this.clamp(x / width) };
            refresh(false);
        });

        // Quick palette.
        const palette = new Gtk.FlowBox({
            max_children_per_line: 9,
            min_children_per_line: 9,
            selection_mode: Gtk.SelectionMode.NONE,
            column_spacing: 4,
            row_spacing: 4,
        });
        for (const hex of PALETTE) {
            const color = this.parser.parse(hex).colors[0];
            if (!color)
                continue;
            const dot = new Gtk.DrawingArea({ content_width: 22, content_height: 22 });
            dot.set_draw_func((_area, context, width, height) => this.paint(context, cr => {
                this.roundedRect(cr, 1, 1, width - 2, height - 2, 5);
                this.setColor(cr, color);
                cr.fillPreserve();
                cr.setSourceRGBA(0.5, 0.5, 0.5, 0.5);
                cr.setLineWidth(1);
                cr.stroke();
            }));
            const pick = new Gtk.Button({ child: dot, tooltip_text: hex });
            pick.add_css_class('flat');
            pick.connect('clicked', () => {
                hsva = this.toHsva({ ...color, alpha: hsva.alpha });
                refresh(false);
            });
            palette.append(pick);
        }

        const title_ = new Gtk.Label({ label: title, xalign: 0 });
        title_.add_css_class('heading');
        const hexRow = new Gtk.Box({ spacing: 8 });
        hexRow.append(new Gtk.Label({ label: _('Hex') }));
        hexRow.append(hexEntry);

        content.append(title_);
        content.append(field);
        content.append(this.labeled(_('Hue'), hueStrip));
        content.append(this.labeled(_('Transparency'), alphaStrip));
        content.append(hexRow);
        content.append(palette);
        return button;
    }

    // ── Widgets ──────────────────────────────────────────────────────────

    private labeled(text: string, widget: Gtk.Widget): Gtk.Box {
        const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 });
        const label = new Gtk.Label({ label: text, xalign: 0 });
        label.add_css_class('caption');
        label.add_css_class('dim-label');
        box.append(label);
        box.append(widget);
        return box;
    }

    /** Calls `onPoint` with the pointer position while the user presses/drags on `area`. */
    private draggable(area: Gtk.DrawingArea,
        onPoint: (x: number, y: number, width: number, height: number) => void): void {
        const drag = new Gtk.GestureDrag();
        let startX = 0;
        let startY = 0;
        const emit = (x: number, y: number): void =>
            onPoint(x, y, Math.max(1, area.get_width()), Math.max(1, area.get_height()));
        drag.connect('drag-begin', (_gesture, x, y) => {
            startX = x;
            startY = y;
            emit(x, y);
        });
        drag.connect('drag-update', (_gesture, dx, dy) => emit(startX + dx, startY + dy));
        area.add_controller(drag);
    }

    // ── Drawing ──────────────────────────────────────────────────────────

    /** GTK hands a GI cairo context; at runtime it is GJS's Cairo.Context. */
    private paint(context: unknown, draw: (cr: Cairo.Context) => void): void {
        const cr = context as Cairo.Context;
        draw(cr);
        cr.$dispose();
    }

    private horizontalFade(cr: Cairo.Context, width: number, height: number): void {
        for (let x = 0; x < width; x++) {
            cr.setSourceRGBA(1, 1, 1, 1 - x / width);
            cr.rectangle(x, 0, 1.5, height);
            cr.fill();
        }
    }

    private verticalFade(cr: Cairo.Context, width: number, height: number): void {
        for (let y = 0; y < height; y++) {
            cr.setSourceRGBA(0, 0, 0, y / height);
            cr.rectangle(0, y, width, 1.5);
            cr.fill();
        }
    }

    /** The selection dot, kept fully inside the drawing area even at the edges. */
    private marker(cr: Cairo.Context, x: number, y: number): void {
        const { width, height } = this.clipSize(cr);
        x = Math.min(Math.max(x, MARKER_RADIUS + 1), width - MARKER_RADIUS - 1);
        y = Math.min(Math.max(y, MARKER_RADIUS + 1), height - MARKER_RADIUS - 1);
        cr.newSubPath();
        cr.arc(x, y, MARKER_RADIUS, 0, 2 * Math.PI);
        cr.setSourceRGBA(0, 0, 0, 0.6);
        cr.setLineWidth(3);
        cr.strokePreserve();
        cr.setSourceRGBA(1, 1, 1, 1);
        cr.setLineWidth(1.5);
        cr.stroke();
    }

    private clipSize(cr: Cairo.Context): { width: number; height: number } {
        const [x1, y1, x2, y2] = cr.clipExtents();
        return { width: x2 - x1, height: y2 - y1 };
    }

    private checkerboard(cr: Cairo.Context, width: number, height: number): void {
        const cell = 6;
        for (let y = 0; y < height; y += cell) {
            for (let x = 0; x < width; x += cell) {
                const light = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
                cr.setSourceRGBA(light ? 0.85 : 0.6, light ? 0.85 : 0.6, light ? 0.85 : 0.6, 1);
                cr.rectangle(x, y, cell, cell);
                cr.fill();
            }
        }
    }

    private roundedRect(cr: Cairo.Context, x: number, y: number, width: number, height: number, radius: number): void {
        const r = Math.min(radius, width / 2, height / 2);
        cr.newSubPath();
        cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
        cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
        cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
        cr.arc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2);
        cr.closePath();
    }

    private setColor(cr: Cairo.Context, color: Rgba): void {
        cr.setSourceRGBA(color.red, color.green, color.blue, color.alpha);
    }

    // ── Color math ───────────────────────────────────────────────────────

    private toHsva(color: Rgba): Hsva {
        const max = Math.max(color.red, color.green, color.blue);
        const min = Math.min(color.red, color.green, color.blue);
        const delta = max - min;
        let hue = 0;
        if (delta > 0) {
            if (max === color.red)
                hue = 60 * (((color.green - color.blue) / delta) % 6);
            else if (max === color.green)
                hue = 60 * ((color.blue - color.red) / delta + 2);
            else
                hue = 60 * ((color.red - color.green) / delta + 4);
        }
        return {
            hue: (hue + 360) % 360,
            saturation: max === 0 ? 0 : delta / max,
            value: max,
            alpha: color.alpha,
        };
    }

    private toRgba(color: Hsva): Rgba {
        const chroma = color.value * color.saturation;
        const sector = (color.hue % 360) / 60;
        const second = chroma * (1 - Math.abs((sector % 2) - 1));
        const [red, green, blue] = sector < 1 ? [chroma, second, 0]
            : sector < 2 ? [second, chroma, 0]
                : sector < 3 ? [0, chroma, second]
                    : sector < 4 ? [0, second, chroma]
                        : sector < 5 ? [second, 0, chroma]
                            : [chroma, 0, second];
        const lift = color.value - chroma;
        return { red: red + lift, green: green + lift, blue: blue + lift, alpha: color.alpha };
    }

    private clamp(value: number): number {
        return Math.min(1, Math.max(0, value));
    }
}
