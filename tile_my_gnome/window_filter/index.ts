import Meta from 'gi://Meta';

import type { Configuration } from '../configuration/index.js';

/**
 * WindowFilter — the window rules: which windows get decorated at all,
 * and which of those are tiled instead of floating.
 */
export class WindowFilter {
    constructor(private readonly configuration: Configuration) {}

    /** Real application windows (not menus, tooltips, docks, the desktop…). */
    isManageable(window: Meta.Window): boolean {
        if (window.is_skip_taskbar() || window.is_override_redirect())
            return false;
        const type = window.get_window_type();
        return type === Meta.WindowType.NORMAL
            || type === Meta.WindowType.DIALOG
            || type === Meta.WindowType.MODAL_DIALOG;
    }

    /** Windows that the layout positions. Everything else floats. */
    isTileable(window: Meta.Window): boolean {
        if (!this.isManageable(window) || window.get_window_type() !== Meta.WindowType.NORMAL)
            return false;
        if (window.is_on_all_workspaces())
            return false;

        const configuration = this.configuration.current;
        if (configuration.floatDialogs && (window.get_transient_for() !== null || this.isFixedSize(window)))
            return false;

        const ids = this.applicationIds(window);
        return !configuration.floatingApps.some(app => ids.includes(app));
    }

    /** Maximized and fullscreen windows also report "cannot resize"; only real fixed-size windows count. */
    private isFixedSize(window: Meta.Window): boolean {
        return !window.allows_resize() && !window.is_maximized() && !window.is_fullscreen();
    }

    /** Every identifier a user might type in the floating-apps rule list. */
    applicationIds(window: Meta.Window): string[] {
        return [
            window.get_wm_class(),
            window.get_wm_class_instance(),
            window.get_gtk_application_id(),
            window.get_sandboxed_app_id(),
        ]
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .map(id => id.toLowerCase());
    }
}
