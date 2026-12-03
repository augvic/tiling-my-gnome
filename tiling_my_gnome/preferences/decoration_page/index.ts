import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import { _ } from '../../translator/index.js';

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
        const page = new Adw.PreferencesPage({ title: _('Borders'), icon_name: 'applications-graphics-symbolic' });
        const r = this.rows;

        page.add(r.group(_('Borders'), '', [
            r.switchRow('border-enabled', _('Show borders')),
            r.spinRow('border-size', _('Thickness'), _('In pixels'), { min: 1, max: 30, step: 1, digits: 0 }),
            r.switchRow('border-radius-auto', _('Detect corners automatically'),
                _('The border follows each window’s shape, with square or rounded corners')),
            this.manualRadiusRow(),
            r.switchRow('border-on-floating', _('Borders on floating windows')),
        ]));

        page.add(this.gradientEditor.build('active-border', _('Active border'),
            _('Focused window. Use several colors for a gradient.')));
        page.add(this.gradientEditor.build('inactive-border', _('Inactive border'), _('Other windows.')));

        page.add(r.group(_('Animation'), _('Rotates the active border’s gradient, like Hyprland’s “borderangle” animation.'), [
            r.switchRow('border-animation', _('Animate gradient')),
            r.spinRow('border-animation-speed', _('Speed'), _('Degrees per second'), { min: 1, max: 720, step: 5, digits: 0 }),
        ]));

        page.add(r.group(_('Opacity'), _('Like Hyprland’s active_opacity / inactive_opacity.'), [
            r.spinRow('active-opacity', _('Focused window'), '', { min: 0.1, max: 1, step: 0.05, digits: 2 }),
            r.spinRow('inactive-opacity', _('Other windows'), '', { min: 0.1, max: 1, step: 0.05, digits: 2 }),
        ]));
        return page;
    }

    /** Only meaningful when automatic detection is off, so only shown then. */
    private manualRadiusRow(): Adw.SpinRow {
        const row = this.rows.spinRow('border-radius', _('Rounding'), _('Radius of the border corners, in pixels'),
            { min: 0, max: 60, step: 1, digits: 0 });
        this.settings.bind('border-radius-auto', row, 'visible', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
        return row;
    }
}

export { ColorPicker, GradientEditor } from './gradient_editor/index.js';
