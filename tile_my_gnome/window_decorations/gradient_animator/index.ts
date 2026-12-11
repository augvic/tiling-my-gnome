import GLib from 'gi://GLib';

const FRAME_INTERVAL_MS = 33;

export type AngleListener = (angleOffset: number) => void;

/**
 * GradientAnimator — a thin runner (§12): ticks ~30 times per second and
 * reports an ever-growing angle; the decorations decide what to repaint.
 */
export class GradientAnimator {
    private sourceId = 0;
    private angle = 0;
    private lastTime = 0;

    get running(): boolean {
        return this.sourceId !== 0;
    }

    start(degreesPerSecond: number, listener: AngleListener): void {
        this.stop();
        this.lastTime = GLib.get_monotonic_time();
        this.sourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_INTERVAL_MS, () => {
            const now = GLib.get_monotonic_time();
            this.angle = (this.angle + (degreesPerSecond * (now - this.lastTime)) / 1_000_000) % 360;
            this.lastTime = now;
            listener(this.angle);
            return GLib.SOURCE_CONTINUE;
        });
    }

    stop(): void {
        if (this.sourceId)
            GLib.source_remove(this.sourceId);
        this.sourceId = 0;
    }
}
