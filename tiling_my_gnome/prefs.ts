import type Adw from 'gi://Adw';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { BorderPainter } from './border_painter/index.js';
import { GradientParser } from './gradient_parser/index.js';
import {
    ColorPicker, ConflictFinder, DecorationPage, GeneralPage, GradientEditor, KeybindingsPage, LayoutsPage,
    Preferences, RowFactory, RulesPage, ShortcutCapture,
} from './preferences/index.js';

/** Composition root of the preferences runtime (a separate GTK process). */
export default class TilingMyGnomePreferences extends ExtensionPreferences {
    override async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
        const settings = this.getSettings();
        const rows = new RowFactory(settings);
        const gradientParser = new GradientParser();

        const preferences = new Preferences(
            new GeneralPage(rows),
            new LayoutsPage(rows),
            new DecorationPage(settings, rows, new GradientEditor(settings, gradientParser, new BorderPainter(), new ColorPicker(gradientParser))),
            new RulesPage(settings, rows),
            new KeybindingsPage(settings, new ShortcutCapture(settings), new ConflictFinder()));
        preferences.fill(window);
    }
}
