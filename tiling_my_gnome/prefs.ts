import type Adw from 'gi://Adw';
import GLib from 'gi://GLib';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { BorderPainter } from './border_painter/index.js';
import { GradientParser } from './gradient_parser/index.js';
import {
    ColorPicker, ConflictFinder, DecorationPage, DefaultsReset, GeneralPage, GradientEditor, KeybindingsPage, LayoutsPage,
    PageTransition, Preferences, RowFactory, RulesPage, ShortcutCapture,
} from './preferences/index.js';
import { Translator, useTranslator } from './translator/index.js';

/** Composition root of the preferences runtime (a separate GTK process). */
export default class TilingMyGnomePreferences extends ExtensionPreferences {
    override async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
        // System language through GNOME's gettext, or the language picked in the preferences.
        this.initTranslations();
        const settings = this.getSettings();
        const translator = new Translator(`${this.path}/locale`, 'tiling-my-gnome');
        translator.setLanguage(settings.get_string('language'));
        useTranslator(translator);

        const rows = new RowFactory(settings);
        const gradientParser = new GradientParser();

        const preferences = new Preferences(
            new GeneralPage(rows, new DefaultsReset(settings)),
            new LayoutsPage(rows),
            new DecorationPage(settings, rows, new GradientEditor(settings, gradientParser, new BorderPainter(), new ColorPicker(gradientParser))),
            new RulesPage(settings, rows),
            new KeybindingsPage(settings, new ShortcutCapture(settings), new ConflictFinder()),
            new PageTransition());
        preferences.fill(window);

        // A new language applies right away: rebuild every page in it (after the
        // selector that triggered the change has finished handling the click).
        const languageId = settings.connect('changed::language', () => {
            translator.setLanguage(settings.get_string('language'));
            GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                preferences.rebuild(window);
                return GLib.SOURCE_REMOVE;
            });
        });
        window.connect('close-request', () => {
            settings.disconnect(languageId);
            return false;
        });
    }
}
