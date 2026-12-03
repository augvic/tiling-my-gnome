import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import { _ } from '../../../translator/index.js';

/**
 * DefaultsReset — a "Restore defaults" button that, after confirmation,
 * puts every setting of the extension back to its original value
 * (layouts, gaps, borders, rules, shortcuts and language).
 */
export class DefaultsReset {
    constructor(private readonly settings: Gio.Settings) {}

    build(): Adw.ButtonRow {
        const row = new Adw.ButtonRow({
            title: _('Restore defaults'),
            start_icon_name: 'edit-undo-symbolic',
        });
        row.add_css_class('destructive-action');
        row.connect('activated', () => this.confirm(row));
        return row;
    }

    private confirm(parent: Gtk.Widget): void {
        const dialog = new Adw.AlertDialog({
            heading: _('Restore all settings?'),
            body: _('Every setting — layouts, gaps, borders, rules, shortcuts and language — goes back to its original value. This cannot be undone.'),
        });
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('restore', _('Restore'));
        dialog.set_response_appearance('restore', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.set_default_response('cancel');
        dialog.set_close_response('cancel');
        dialog.connect('response', (_dialog: Adw.AlertDialog, response: string) => {
            if (response === 'restore')
                this.restore();
        });
        dialog.present(parent);
    }

    private restore(): void {
        const schema = this.settings.settings_schema;
        for (const key of schema.list_keys())
            this.settings.reset(key);
    }
}
