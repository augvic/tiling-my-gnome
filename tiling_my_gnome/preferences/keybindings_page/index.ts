import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import type { ConflictFinder } from './conflict_finder/index.js';
import type { ShortcutCapture } from './shortcut_capture/index.js';

interface ShortcutEntry {
    readonly key: string;
    readonly title: string;
}

const SECTIONS: readonly { title: string; entries: readonly ShortcutEntry[] }[] = [
    {
        title: 'Foco',
        entries: [
            { key: 'focus-left', title: 'Focar à esquerda' },
            { key: 'focus-right', title: 'Focar à direita' },
            { key: 'focus-up', title: 'Focar acima' },
            { key: 'focus-down', title: 'Focar abaixo' },
        ],
    },
    {
        title: 'Mover',
        entries: [
            { key: 'swap-left', title: 'Trocar com a da esquerda' },
            { key: 'swap-right', title: 'Trocar com a da direita' },
            { key: 'swap-up', title: 'Trocar com a de cima' },
            { key: 'swap-down', title: 'Trocar com a de baixo' },
            { key: 'promote-master', title: 'Promover para master / primeira posição' },
        ],
    },
    {
        title: 'Layout',
        entries: [
            { key: 'cycle-layout', title: 'Próximo layout' },
            { key: 'grow-ratio', title: 'Aumentar janela focada' },
            { key: 'shrink-ratio', title: 'Diminuir janela focada' },
            { key: 'close-window', title: 'Fechar janela focada' },
            { key: 'toggle-floating', title: 'Alternar janela flutuante' },
            { key: 'toggle-tiling', title: 'Ligar/desligar tiling' },
            { key: 'retile', title: 'Reorganizar do zero (traz de volta janelas soltas, tamanhos e layout padrão)' },
        ],
    },
];

/** KeybindingsPage — one row per shortcut: click to record, button to reset. */
export class KeybindingsPage {
    constructor(
        private readonly settings: Gio.Settings,
        private readonly capture: ShortcutCapture,
        private readonly conflicts: ConflictFinder,
    ) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: 'Atalhos', icon_name: 'input-keyboard-symbolic' });
        page.add(new Adw.PreferencesGroup({
            description: 'Clique numa linha para gravar um novo atalho. Atalhos que já são usados pelo GNOME ou por outra extensão aparecem com um aviso.',
        }));
        for (const section of SECTIONS) {
            const group = new Adw.PreferencesGroup({ title: section.title });
            for (const entry of section.entries)
                group.add(this.row(entry));
            page.add(group);
        }
        return page;
    }

    private row(entry: ShortcutEntry): Adw.ActionRow {
        const row = new Adw.ActionRow({ title: entry.title, activatable: true });
        const label = new Gtk.ShortcutLabel({ disabled_text: 'Desativado', valign: Gtk.Align.CENTER });
        const warning = new Gtk.Image({
            icon_name: 'dialog-warning-symbolic',
            valign: Gtk.Align.CENTER,
            visible: false,
        });
        warning.add_css_class('warning');
        const sync = (): void => {
            const accelerator = this.settings.get_strv(entry.key)[0] ?? '';
            label.set_accelerator(accelerator);
            const owner = this.conflicts.find(accelerator);
            warning.set_visible(owner !== null);
            row.set_subtitle(owner ? `Já usado por “${owner}”` : '');
        };
        sync();

        const reset = new Gtk.Button({ icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER, tooltip_text: 'Restaurar padrão' });
        reset.add_css_class('flat');
        reset.connect('clicked', () => this.settings.reset(entry.key));

        row.add_suffix(warning);
        row.add_suffix(label);
        row.add_suffix(reset);
        row.connect('activated', () => this.capture.open(row, entry.key, entry.title));

        const id = this.settings.connect(`changed::${entry.key}`, sync);
        row.connect('destroy', () => this.settings.disconnect(id));
        return row;
    }
}

export { ConflictFinder } from './conflict_finder/index.js';
export { ShortcutCapture } from './shortcut_capture/index.js';
