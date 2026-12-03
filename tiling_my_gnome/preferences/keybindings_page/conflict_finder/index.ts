import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

/** GNOME's own shortcut lists that an extension shortcut could collide with. */
const GNOME_SCHEMAS = [
    'org.gnome.desktop.wm.keybindings',
    'org.gnome.shell.keybindings',
    'org.gnome.mutter.keybindings',
    'org.gnome.mutter.wayland.keybindings',
    'org.gnome.settings-daemon.plugins.media-keys',
] as const;

/** Our own schema: never a conflict with itself. */
const OWN_SCHEMA = 'org.gnome.shell.extensions.tiling-my-gnome';

interface Binding {
    /** Human-readable owner, e.g. `switch-to-workspace-left` or `shortcut (dash-to-dock@micxgx.gmail.com)`. */
    readonly owner: string;
    readonly keyval: number;
    readonly modifiers: number;
}

/**
 * ConflictFinder — tells whether an accelerator is already taken by one of
 * GNOME's own shortcuts (window manager, shell, media keys) or by another
 * installed extension (dash-to-dock's Super+Q, for instance).
 */
export class ConflictFinder {
    private bindings: Binding[] | null = null;
    private readonly watched: Gio.Settings[] = [];

    /** Who uses this accelerator, or null when it is free. */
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
        const bindings: Binding[] = [];

        const defaultSource = Gio.SettingsSchemaSource.get_default();
        for (const id of GNOME_SCHEMAS) {
            const schema = defaultSource?.lookup(id, true);
            if (schema)
                this.collect(schema, key => key, false, bindings);
        }

        for (const [uuid, directory] of this.extensionSchemaDirectories()) {
            let source: Gio.SettingsSchemaSource;
            try {
                source = Gio.SettingsSchemaSource.new_from_directory(directory, defaultSource, false);
            } catch {
                continue;
            }
            const [ids] = source.list_schemas(false);
            for (const id of ids) {
                const schema = id === OWN_SCHEMA ? null : source.lookup(id, false);
                if (schema)
                    this.collect(schema, key => `${key} (${uuid})`, true, bindings);
            }
        }

        this.bindings = bindings;
        return bindings;
    }

    /**
     * Adds every accelerator stored in `schema`. Extension schemas also hold
     * ordinary string lists, so there only values with a modifier count.
     */
    private collect(schema: Gio.SettingsSchema, label: (key: string) => string,
        requireModifier: boolean, bindings: Binding[]): void {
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
                if (parsed && (!requireModifier || parsed.modifiers !== 0))
                    bindings.push({ owner: label(key), ...parsed });
            }
        }
    }

    /** `[uuid, schemas folder]` of every installed extension (user and system). */
    private extensionSchemaDirectories(): [string, string][] {
        const roots = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()]
            .map(base => GLib.build_filenamev([base, 'gnome-shell', 'extensions']));
        const found: [string, string][] = [];
        for (const root of roots) {
            let enumerator: Gio.FileEnumerator;
            try {
                enumerator = Gio.File.new_for_path(root).enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
            } catch {
                continue;
            }
            for (let info = enumerator.next_file(null); info; info = enumerator.next_file(null)) {
                const uuid = info.get_name();
                const directory = GLib.build_filenamev([root, uuid, 'schemas']);
                if (GLib.file_test(GLib.build_filenamev([directory, 'gschemas.compiled']), GLib.FileTest.EXISTS))
                    found.push([uuid, directory]);
            }
        }
        return found;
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
