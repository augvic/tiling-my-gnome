import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type { LayoutName } from '../configuration/index.js';

const VISIBLE_MS = 900;
const FADE_MS = 200;

/**
 * LayoutIndicator — a short on-screen label ("Dwindle", "Master", …)
 * shown in the middle of a monitor when its layout changes.
 */
export class LayoutIndicator {
    private label: St.Label | null = null;
    private hideSourceId = 0;

    /** Announces `layout` by its display name (layout names are never translated). */
    showLayout(monitorIndex: number, layout: LayoutName): void {
        const names: Record<LayoutName, string> = {
            dwindle: 'Dwindle',
            master: 'Master',
            grid: 'Grid',
            columns: 'Columns',
            monocle: 'Monocle',
        };
        this.show(monitorIndex, names[layout]);
    }

    show(monitorIndex: number, text: string): void {
        const monitor = Main.layoutManager.monitors[monitorIndex] ?? Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        this.clear();
        const label = new St.Label({
            text,
            style: 'font-size: 20pt; font-weight: bold; color: white; padding: 16px 32px;'
                + 'border-radius: 16px; background-color: rgba(20, 20, 20, 0.85);',
            opacity: 0,
        });
        Main.layoutManager.uiGroup.add_child(label);
        const [, naturalWidth] = label.get_preferred_width(-1);
        const [, naturalHeight] = label.get_preferred_height(-1);
        label.set_position(
            Math.round(monitor.x + (monitor.width - naturalWidth) / 2),
            Math.round(monitor.y + (monitor.height - naturalHeight) / 2));
        label.ease({ opacity: 255, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        this.label = label;

        this.hideSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, VISIBLE_MS, () => {
            this.hideSourceId = 0;
            label.ease({
                opacity: 0,
                duration: FADE_MS,
                mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onComplete: () => {
                    if (this.label === label)
                        this.clear();
                },
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy(): void {
        this.clear();
    }

    private clear(): void {
        if (this.hideSourceId) {
            GLib.source_remove(this.hideSourceId);
            this.hideSourceId = 0;
        }
        this.label?.destroy();
        this.label = null;
    }
}
