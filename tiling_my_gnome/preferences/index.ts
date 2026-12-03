import type Adw from 'gi://Adw';

import type { DecorationPage } from './decoration_page/index.js';
import type { GeneralPage } from './general_page/index.js';
import type { KeybindingsPage } from './keybindings_page/index.js';
import type { LayoutsPage } from './layouts_page/index.js';
import type { RulesPage } from './rules_page/index.js';

/** Preferences — assembles the preferences window from its pages. */
export class Preferences {
    constructor(
        private readonly general: GeneralPage,
        private readonly layouts: LayoutsPage,
        private readonly decoration: DecorationPage,
        private readonly rules: RulesPage,
        private readonly keybindings: KeybindingsPage,
    ) {}

    fill(window: Adw.PreferencesWindow): void {
        window.set_default_size(760, 820);
        window.set_search_enabled(true);
        window.add(this.general.build());
        window.add(this.layouts.build());
        window.add(this.decoration.build());
        window.add(this.rules.build());
        window.add(this.keybindings.build());
    }
}

export { ColorPicker, DecorationPage, GradientEditor } from './decoration_page/index.js';
export { GeneralPage } from './general_page/index.js';
export { ConflictFinder, KeybindingsPage, ShortcutCapture } from './keybindings_page/index.js';
export { LayoutsPage } from './layouts_page/index.js';
export { RowFactory } from './row_factory/index.js';
export { RulesPage } from './rules_page/index.js';
