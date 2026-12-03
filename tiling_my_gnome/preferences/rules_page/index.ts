import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import type { RowFactory } from '../row_factory/index.js';

const KEY = 'floating-apps';

/** RulesPage — which windows never tile. */
export class RulesPage {
    constructor(
        private readonly settings: Gio.Settings,
        private readonly rows: RowFactory,
    ) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: 'Regras', icon_name: 'emblem-system-symbolic' });

        page.add(this.rows.group('Janelas flutuantes', '', [
            this.rows.switchRow('float-dialogs', 'Diálogos sempre flutuam',
                'Janelas filhas (transient) e de tamanho fixo não entram no layout'),
        ]));

        const apps = new Adw.PreferencesGroup({
            title: 'Apps que sempre flutuam',
            description: 'Use o app id (ex.: org.gnome.Calculator) ou o WM_CLASS. '
                + 'Para descobrir: Alt+F2 → lg → aba "Windows".',
        });
        const add = new Adw.EntryRow({ title: 'Adicionar app id ou WM_CLASS', show_apply_button: true });
        add.connect('apply', () => {
            const value = add.get_text().trim();
            const current = this.settings.get_strv(KEY);
            if (value.length > 0 && !current.includes(value))
                this.settings.set_strv(KEY, [...current, value]);
            add.set_text('');
        });
        apps.add(add);

        let listed: Adw.ActionRow[] = [];
        const rebuild = (): void => {
            for (const row of listed)
                apps.remove(row);
            listed = this.settings.get_strv(KEY).map(app => {
                const row = new Adw.ActionRow({ title: app });
                const remove = new Gtk.Button({ icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER, tooltip_text: 'Remover' });
                remove.add_css_class('flat');
                remove.connect('clicked', () =>
                    this.settings.set_strv(KEY, this.settings.get_strv(KEY).filter(item => item !== app)));
                row.add_suffix(remove);
                apps.add(row);
                return row;
            });
        };
        rebuild();
        const id = this.settings.connect(`changed::${KEY}`, rebuild);
        apps.connect('destroy', () => this.settings.disconnect(id));
        page.add(apps);
        return page;
    }
}
