import type Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GdkPixbuf from 'gi://GdkPixbuf';
import type Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';

/** A region in logical pixels, before the window's visual scale and translation. */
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
        const transformed = actor.scale_x !== 1 || actor.scale_y !== 1 || actor.translation_x !== 0 || actor.translation_y !== 0;
        const sample = transformed ? this.project(actor, area) : area;
        if (sample.width < 1 || sample.height < 1) {
            callback(null);
            return;
        }
        const x = Math.floor(sample.x);
        const y = Math.floor(sample.y);
        const clip = new Mtk.Rectangle({
            x, y,
            width: Math.ceil(sample.x + sample.width) - x,
            height: Math.ceil(sample.y + sample.height) - y,
        });
        // Mutter clips the capture to the actor's allocation. A sample that
        // crosses that boundary during a move cannot describe the whole corner.
        if (transformed && (clip.x < Math.floor(actor.x) || clip.y < Math.floor(actor.y)
            || clip.x + clip.width > Math.floor(actor.x) + Math.ceil(actor.width)
            || clip.y + clip.height > Math.floor(actor.y) + Math.ceil(actor.height))) {
            callback(null);
            return;
        }
        let content: Clutter.Content | null = null;
        const override = actor.get_opacity_override();
        try {
            // Paint as if fully opaque without touching the opacity property itself:
            // setting it would cancel a running fade-in and leave the window half transparent.
            actor.set_opacity_override(255);
            content = actor.paint_to_content(clip);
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
            let pixels: GdkPixbuf.Pixbuf | null;
            try {
                pixels = Shell.Screenshot.composite_to_stream_finish(result);
                if (pixels && transformed)
                    pixels = this.restoreCoordinates(pixels, clip, sample, area);
            } catch {
                pixels = null;
            }
            callback(pixels);
        });
    }

    private project(actor: Meta.WindowActor, area: CaptureArea): CaptureArea {
        const [pivotX, pivotY] = actor.get_pivot_point();
        return {
            x: area.x + actor.translation_x + (actor.x + actor.width * pivotX - area.x) * (1 - actor.scale_x),
            y: area.y + actor.translation_y + (actor.y + actor.height * pivotY - area.y) * (1 - actor.scale_y),
            width: area.width * actor.scale_x,
            height: area.height * actor.scale_y,
        };
    }

    /** Convert the capture back to window pixels, including unequal scales along the two axes. */
    private restoreCoordinates(pixels: GdkPixbuf.Pixbuf, clip: Mtk.Rectangle, sample: CaptureArea, area: CaptureArea): GdkPixbuf.Pixbuf | null {
        const width = Math.round(area.width);
        const height = Math.round(area.height);
        const restored = GdkPixbuf.Pixbuf.new(pixels.get_colorspace(), pixels.get_has_alpha(), pixels.get_bits_per_sample(), width, height);
        if (!restored)
            return null;
        const scaleX = width * clip.width / (sample.width * pixels.get_width());
        const scaleY = height * clip.height / (sample.height * pixels.get_height());
        pixels.scale(restored, 0, 0, width, height,
            (clip.x - sample.x) * width / sample.width, (clip.y - sample.y) * height / sample.height,
            scaleX, scaleY, GdkPixbuf.InterpType.BILINEAR);
        return restored;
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
