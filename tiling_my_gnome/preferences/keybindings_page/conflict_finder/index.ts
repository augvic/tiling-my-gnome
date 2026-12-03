import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

/** GNOME's own shortcut lists that an extension shortcut could collide with. */
const GNOME_SCHEMAS = [
    'org.gnome.desktop.wm.keybindings',
    'org.gnome.shell.keybindings',
    'org.gnome.mutter.keybindings',
    'org.gnome.mutter.wayland.keybindings',
    'org.gnome.settings-daemon.plugins.media-keys',
] as const;

interface Binding {
    readonly owner: string;
    readonly keyval: number;
    readonly modifiers: number;
}

/**
 * ConflictFinder — tells whether an accelerator is already taken by one of
 * GNOME's own shortcuts (window manager, shell, media keys).
 */
export class ConflictFinder {
    private bindings: Binding[] | null = null;
    private readonly watched: Gio.Settings[] = [];

    /** The GNOME shortcut name using this accelerator, or null when it is free. */
    find(accelerator: string): string | null {
        const parsed = this.parse(accelerator);
        if (!parsed)
            return null;
        const match = this.all().find(binding => binding.keyval === parsed.keyval && binding.modifiers === parsed.modifiers);
        return match?.owner ?? null;
    }

    private all(): Binding[] {
        if (this.bindings)
            return this.bindings;
        const source = Gio.SettingsSchemaSource.get_default();
        const bindings: Binding[] = [];
        for (const id of GNOME_SCHEMAS) {
            const schema = source?.lookup(id, true);
            if (!schema)
                continue;
            const settings = new Gio.Settings({ settings_schema: schema });
            settings.connect('changed', () => {
                this.bindings = null;
            });
            this.watched.push(settings);
            for (const key of schema.list_keys()) {
                if (schema.get_key(key).get_value_type().dup_string() !== 'as')
                    continue;
                for (const accelerator of settings.get_strv(key)) {
                    const parsed = this.parse(accelerator);
                    if (parsed)
                        bindings.push({ owner: key, ...parsed });
                }
            }
        }
        this.bindings = bindings;
        return bindings;
    }

    private parse(accelerator: string): { keyval: number; modifiers: number } | null {
        if (accelerator.length === 0)
            return null;
        const [ok, keyval, modifiers] = Gtk.accelerator_parse(accelerator);
        if (!ok || keyval === 0)
            return null;
        return { keyval, modifiers: modifiers ?? 0 };
    }
}
