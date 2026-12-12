import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const THEME_MY_GNOME = 'theme-my-gnome@augvic';
const SCHEMA = 'org.gnome.shell.extensions.theme-my-gnome';
const KEYS = ['top-bar-floating', 'top-bar-islands'];
/** The extension is running (ExtensionState.ACTIVE, ENABLED before GNOME 46). */
const ACTIVE = 1;
/**
 * How far below the room it takes Theme My GNOME draws a floating top bar, or its islands (its top_bar GAP): the room
 * stays the bar's own height, so a maximized window is sized once as the bar settles on the top edge.
 */
const FLOATING_GAP = 8;

/** Theme My GNOME's extension object, as GNOME's extension manager has it; no GObject in the typings. */
interface ExtensionEntry {
    readonly uuid: string;
    readonly state: number;
    readonly dir: Gio.File;
}

interface ExtensionManager {
    lookup(uuid: string): ExtensionEntry | undefined;
    connect(signal: string, callback: (manager: unknown, extension: ExtensionEntry) => void): number;
    disconnect(id: number): void;
}

/**
 * TopBarInset — how much of the top of a monitor's work area the top bar covers. The work area already leaves out the
 * bar's room, whatever its height; Theme My GNOME draws a floating bar lower than that room, over the top of the work
 * area, so the gap above the top windows is counted from the bar's bottom as drawn, as on the other sides.
 */
export class TopBarInset {
    private settings: Gio.Settings | null = null;
    private readonly settingsIds: number[] = [];
    private stateId = 0;
    private changed: () => void = () => {};

    start(changed: () => void): void {
        this.changed = changed;
        const manager = Main.extensionManager as unknown as ExtensionManager;
        this.stateId = manager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid !== THEME_MY_GNOME)
                return;
            this.load();
            this.changed();
        });
        this.load();
    }

    stop(): void {
        if (this.stateId)
            (Main.extensionManager as unknown as ExtensionManager).disconnect(this.stateId);
        this.stateId = 0;
        this.unload();
    }

    /** Pixels at the top of the monitor's work area under the bar: none where the bar is not, or sits on its room. */
    for(monitor: number): number {
        if (this.settings === null || monitor !== Main.layoutManager.primaryIndex)
            return 0;
        return KEYS.some(key => this.settings!.get_boolean(key)) ? FLOATING_GAP : 0;
    }

    private load(): void {
        this.unload();
        const extension = (Main.extensionManager as unknown as ExtensionManager).lookup(THEME_MY_GNOME);
        const schemas = extension?.state === ACTIVE ? extension.dir.get_child('schemas').get_path() : null;
        if (!schemas)
            return;
        try {
            const source = Gio.SettingsSchemaSource.new_from_directory(schemas, Gio.SettingsSchemaSource.get_default(), false);
            const schema = source.lookup(SCHEMA, false);
            if (!schema || !KEYS.every(key => schema.has_key(key)))
                return;
            const settings = new Gio.Settings({ settings_schema: schema });
            for (const key of KEYS)
                this.settingsIds.push(settings.connect(`changed::${key}`, () => this.changed()));
            this.settings = settings;
        } catch {
            this.settings = null;
        }
    }

    private unload(): void {
        for (const id of this.settingsIds)
            this.settings?.disconnect(id);
        this.settingsIds.length = 0;
        this.settings = null;
    }
}
