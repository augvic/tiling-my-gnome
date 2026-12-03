import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import type { RowFactory } from '../row_factory/index.js';
import type { GradientEditor } from './gradient_editor/index.js';

/** DecorationPage — borders, gradients, gradient animation and opacity. */
export class DecorationPage {
    constructor(
        private readonly settings: Gio.Settings,
        private readonly rows: RowFactory,
        private readonly gradientEditor: GradientEditor,
    ) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: 'Bordas', icon_name: 'applications-graphics-symbolic' });
        const r = this.rows;

        page.add(r.group('Bordas', '', [
            r.switchRow('border-enabled', 'Mostrar bordas'),
            r.spinRow('border-size', 'Espessura', 'Em pixels', { min: 1, max: 30, step: 1, digits: 0 }),
            r.switchRow('border-radius-auto', 'Detectar cantos automaticamente',
                'A borda acompanha o formato de cada janela, com cantos retos ou arredondados'),
            this.manualRadiusRow(),
            r.switchRow('border-on-floating', 'Bordas em janelas flutuantes'),
        ]));

        page.add(this.gradientEditor.build('active-border', 'Borda ativa', 'Janela com foco. Use várias cores para um gradiente.'));
        page.add(this.gradientEditor.build('inactive-border', 'Borda inativa', 'Demais janelas.'));

        page.add(r.group('Animação', 'Gira o gradiente da borda ativa, como a animação "borderangle" do Hyprland.', [
            r.switchRow('border-animation', 'Animar gradiente'),
            r.spinRow('border-animation-speed', 'Velocidade', 'Graus por segundo', { min: 1, max: 720, step: 5, digits: 0 }),
        ]));

        page.add(r.group('Opacidade', 'Como active_opacity / inactive_opacity do Hyprland.', [
            r.spinRow('active-opacity', 'Janela com foco', '', { min: 0.1, max: 1, step: 0.05, digits: 2 }),
            r.spinRow('inactive-opacity', 'Demais janelas', '', { min: 0.1, max: 1, step: 0.05, digits: 2 }),
        ]));
        return page;
    }

    /** Only meaningful when automatic detection is off, so only shown then. */
    private manualRadiusRow(): Adw.SpinRow {
        const row = this.rows.spinRow('border-radius', 'Arredondamento', 'Raio dos cantos da borda, em pixels',
            { min: 0, max: 60, step: 1, digits: 0 });
        this.settings.bind('border-radius-auto', row, 'visible', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
        return row;
    }
}

export { ColorPicker, GradientEditor } from './gradient_editor/index.js';
