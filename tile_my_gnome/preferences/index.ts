import type Adw from 'gi://Adw';
import GLib from 'gi://GLib';

import type { DecorationPage } from './decoration_page/index.js';
import type { GeneralPage } from './general_page/index.js';
import type { KeybindingsPage } from './keybindings_page/index.js';
import type { LayoutsPage } from './layouts_page/index.js';
import type { PageTransition } from './page_transition/index.js';
import type { RulesPage } from './rules_page/index.js';

const MIN_WIDTH = 400;

/** Preferences — assembles the preferences window from its pages. */
export class Preferences {
    constructor(
        private readonly general: GeneralPage,
        private readonly layouts: LayoutsPage,
        private readonly decoration: DecorationPage,
        private readonly rules: RulesPage,
        private readonly keybindings: KeybindingsPage,
        private readonly transition: PageTransition,
    ) {}

    private pages: Adw.PreferencesPage[] = [];

    fill(window: Adw.PreferencesWindow): void {
        window.set_default_size(760, 820);
        // Narrower than this, the page tabs at the bottom cut their names in some languages.
        window.set_size_request(MIN_WIDTH, -1);
        window.set_search_enabled(true);
        this.addPages(window);
        // Every page opens at its very top, with nothing focused: GTK would
        // otherwise focus the page's first field (and keep the old scroll).
        this.transition.attach(window, () => this.showFromTop(window));
        window.connect('map', () => this.showFromTop(window));
    }

    /** Builds every page again, e.g. after the interface language changed. */
    rebuild(window: Adw.PreferencesWindow): void {
        this.transition.without(window, () => {
            for (const page of this.pages)
                window.remove(page);
            this.addPages(window);
            const first = this.pages[0];
            if (first)
                window.set_visible_page(first);
        });
        this.showFromTop(window);
    }

    private showFromTop(window: Adw.PreferencesWindow): void {
        window.get_visible_page()?.scroll_to_top();
        window.set_focus(null);
        // GTK moves the focus into the new page after this signal: drop it again.
        GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            window.get_visible_page()?.scroll_to_top();
            window.set_focus(null);
            return GLib.SOURCE_REMOVE;
        });
    }

    private addPages(window: Adw.PreferencesWindow): void {
        this.pages = [
            this.general.build(),
            this.layouts.build(),
            this.decoration.build(),
            this.rules.build(),
            this.keybindings.build(),
        ];
        for (const page of this.pages)
            window.add(page);
    }
}

export { ColorPicker, DecorationPage, GradientEditor } from './decoration_page/index.js';
export { DefaultsReset, GeneralPage } from './general_page/index.js';
export { ConflictFinder, KeybindingsPage, ShortcutCapture } from './keybindings_page/index.js';
export { LayoutsPage } from './layouts_page/index.js';
export { PageTransition } from './page_transition/index.js';
export { RowFactory } from './row_factory/index.js';
export { RulesPage } from './rules_page/index.js';
