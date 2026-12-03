import type Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import type GdkPixbuf from 'gi://GdkPixbuf';
import type Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';

/** A region of the screen, in stage (logical pixel) coordinates. */
export interface CaptureArea {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export type CaptureCallback = (pixbuf: GdkPixbuf.Pixbuf | null) => void;

/**
 * WindowCapture — reads the pixels a window actually drew in an area,
 * rendered offscreen (other windows on top do not matter). The window is
 * captured at full opacity even while it is faded or kept hidden.
 */
export class WindowCapture {
    capture(actor: Meta.WindowActor, area: CaptureArea, callback: CaptureCallback): void {
        // Mid-animation (scaled or shifted) the pixels are not where the window really is.
        if (actor.scale_x !== 1 || actor.scale_y !== 1 || actor.translation_x !== 0 || actor.translation_y !== 0) {
            callback(null);
            return;
        }
        let content: Clutter.Content | null = null;
        const override = actor.get_opacity_override();
        try {
            // Paint as if fully opaque without touching the opacity property itself:
            // setting it would cancel a running fade-in and leave the window half transparent.
            actor.set_opacity_override(255);
            content = actor.paint_to_content(new Mtk.Rectangle({
                x: Math.round(area.x),
                y: Math.round(area.y),
                width: Math.max(1, Math.round(area.width)),
                height: Math.max(1, Math.round(area.height)),
            }));
        } catch {
            content = null;
        } finally {
            actor.set_opacity_override(override);
        }
        const texture = (content as Clutter.TextureContent | null)?.get_texture() ?? null;
        if (!texture) {
            callback(null);
            return;
        }
        const stream = Gio.MemoryOutputStream.new_resizable();
        Shell.Screenshot.composite_to_stream(texture, 0, 0, -1, -1, 1, null, 0, 0, 1, stream, (_source, result) => {
            try {
                callback(Shell.Screenshot.composite_to_stream_finish(result));
            } catch {
                callback(null);
            }
        });
    }

    /** Mean alpha (0..255) of a captured area. */
    averageAlpha(pixbuf: GdkPixbuf.Pixbuf): number {
        if (pixbuf.get_n_channels() < 4)
            return 255;
        const pixels = pixbuf.get_pixels();
        const stride = pixbuf.get_rowstride();
        let sum = 0;
        let count = 0;
        for (let y = 0; y < pixbuf.get_height(); y++) {
            for (let x = 0; x < pixbuf.get_width(); x++) {
                sum += pixels[y * stride + x * 4 + 3] ?? 0;
                count++;
            }
        }
        return count > 0 ? sum / count : 0;
    }
}
