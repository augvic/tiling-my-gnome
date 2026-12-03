import Gio from 'gi://Gio';
import St from 'gi://St';

import { _ } from '../translator/index.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import type { Configuration, TilingConfiguration } from '../configuration/index.js';

/** Whatever can open the extension's preferences window (the Extension itself). */
export interface PreferencesOpener {
    openPreferences(): void;
}

/** Opacity of the panel icon while tiling is off. */
const DISABLED_OPACITY = 110;

/**
 * PanelIndicator — the adapter in the top bar: an icon whose menu turns
 * tiling on or off and opens the preferences.
 */
export class PanelIndicator {
    private button: PanelMenu.Button | null = null;
    private icon: St.Icon | null = null;
    private toggle: PopupMenu.PopupSwitchMenuItem | null = null;

    constructor(
        private readonly configuration: Configuration,
        private readonly opener: PreferencesOpener,
        private readonly iconPath: string,
        private readonly role: string,
    ) {}

    /** Shows, hides or updates the indicator to match the settings. */
    sync(config: TilingConfiguration = this.configuration.current): void {
        if (!config.showPanelIcon) {
            this.destroy();
            return;
        }
        if (!this.button)
            this.create();
        this.toggle?.setToggleState(config.tilingEnabled);
        if (this.icon)
            this.icon.opacity = config.tilingEnabled ? 255 : DISABLED_OPACITY;
    }

    /**
     * Rewrites the menu items (e.g. in a new interface language). The button
     * itself is kept, so the icon stays where it is in the top bar.
     */
    refreshTexts(): void {
        if (!this.button) {
            this.sync();
            return;
        }
        (this.button.menu as PopupMenu.PopupMenu).removeAll();
        this.populateMenu(this.button);
    }

    destroy(): void {
        this.button?.destroy();
        this.button = null;
        this.icon = null;
        this.toggle = null;
    }

    private create(): void {
        const button = new PanelMenu.Button(0.5, 'Tiling My GNOME', false);
        const icon = new St.Icon({
            gicon: Gio.FileIcon.new(Gio.File.new_for_path(this.iconPath)),
            style_class: 'system-status-icon',
        });
        button.add_child(icon);
        this.populateMenu(button);

        Main.panel.addToStatusArea(this.role, button);
        this.button = button;
        this.icon = icon;
    }

    private populateMenu(button: PanelMenu.Button): void {
        const menu = button.menu as PopupMenu.PopupMenu;
        const toggle = new PopupMenu.PopupSwitchMenuItem(_('Automatic tiling'), this.configuration.current.tilingEnabled);
        toggle.connect('toggled', (_item: PopupMenu.PopupSwitchMenuItem, state: boolean) =>
            this.configuration.setTilingEnabled(state));
        menu.addMenuItem(toggle);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const settings = new PopupMenu.PopupImageMenuItem(_('Settings'), 'emblem-system-symbolic');
        settings.connect('activate', () => this.opener.openPreferences());
        menu.addMenuItem(settings);
        this.toggle = toggle;
    }
}
