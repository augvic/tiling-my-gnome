import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

export interface SpinRange {
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly digits: number;
}

export interface ComboOption {
    readonly value: string;
    readonly label: string;
}

/**
 * RowFactory — builds the preference rows that are bound one-to-one to a
 * settings key, so every page declares *what* it shows, never *how*.
 */
export class RowFactory {
    constructor(private readonly settings: Gio.Settings) {}

    group(title: string, description: string, rows: readonly Gtk.Widget[]): Adw.PreferencesGroup {
        const group = new Adw.PreferencesGroup({ title, description });
        for (const row of rows)
            group.add(row);
        return group;
    }

    switchRow(key: string, title: string, subtitle = ''): Adw.SwitchRow {
        const row = new Adw.SwitchRow({ title, subtitle });
        this.settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    spinRow(key: string, title: string, subtitle: string, range: SpinRange): Adw.SpinRow {
        const row = Adw.SpinRow.new_with_range(range.min, range.max, range.step);
        row.set_title(title);
        row.set_subtitle(subtitle);
        row.set_digits(range.digits);
        this.settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    comboRow(key: string, title: string, subtitle: string, options: readonly ComboOption[]): Adw.ComboRow {
        const row = new Adw.ComboRow({
            title,
            subtitle,
            model: Gtk.StringList.new(options.map(option => option.label)),
        });
        const sync = (): void => {
            const index = options.findIndex(option => option.value === this.settings.get_string(key));
            if (index >= 0 && row.get_selected() !== index)
                row.set_selected(index);
        };
        sync();
        row.connect('notify::selected', () => {
            const option = options[row.get_selected()];
            if (option && option.value !== this.settings.get_string(key))
                this.settings.set_string(key, option.value);
        });
        const id = this.settings.connect(`changed::${key}`, sync);
        row.connect('destroy', () => this.settings.disconnect(id));
        return row;
    }
}
