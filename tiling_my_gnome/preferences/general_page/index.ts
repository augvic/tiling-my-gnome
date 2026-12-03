import Adw from 'gi://Adw';

import { _ } from '../../translator/index.js';

import type { ComboOption, RowFactory } from '../row_factory/index.js';
import type { DefaultsReset } from './defaults_reset/index.js';

/** GeneralPage — tiling on/off, default layout, new-window behavior, gaps and animations. */
export class GeneralPage {
    constructor(
        private readonly rows: RowFactory,
        private readonly defaultsReset: DefaultsReset,
    ) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: _('General'), icon_name: 'view-grid-symbolic' });
        const r = this.rows;

        page.add(r.group(_('Language'), '', [
            r.comboRow('language', _('Interface language'),
                _('Applies right away, here and in the top bar menu'), this.languageOptions()),
        ]));

        page.add(r.group(_('Tiling'), _('Windows arrange themselves following the layout of each workspace.'), [
            r.switchRow('tiling-enabled', _('Arrange windows automatically')),
            r.switchRow('show-panel-icon', _('Top bar icon'), _('A menu to turn tiling on or off and open these settings')),
            r.comboRow('default-layout', _('Default layout'),
                _('Used on every workspace; change it per workspace with the cycle shortcut'), this.layoutOptions()),
            r.comboRow('new-window-position', _('New window position'),
                _('Where a newly opened window enters the layout order'), [
                    { value: 'after-focused', label: _('After the focused window') },
                    { value: 'end', label: _('At the end') },
                    { value: 'start', label: _('At the start') },
                ]),
            r.switchRow('focus-new-windows', _('Focus new windows')),
            r.switchRow('drag-to-swap', _('Drag to swap'), _('Dropping a window onto another swaps them')),
        ]));

        page.add(r.group(_('Gaps'), '', [
            r.spinRow('gaps-inner', _('Between windows'), _('Distance between two neighboring windows, in pixels'),
                { min: 0, max: 200, step: 1, digits: 0 }),
            r.spinRow('gaps-outer', _('Screen edges'), _('Distance between the windows and the screen edges, in pixels'),
                { min: 0, max: 200, step: 1, digits: 0 }),
            r.switchRow('smart-gaps', _('Smart gaps'), _('No gaps and no border when there is a single window')),
        ]));

        page.add(r.group(_('Animations'),
            _('New windows appear right in their place (growing and fading in), and the others slide to their new position whenever the layout changes: opening, closing, minimizing, swapping, resizing.'), [
                r.switchRow('animations-enabled', _('Animate windows')),
                r.spinRow('animation-duration', _('Duration'), _('In milliseconds'), { min: 50, max: 1000, step: 10, digits: 0 }),
            ]));
        page.add(r.group('', '', [this.defaultsReset.build()]));
        return page;
    }

    /** Language names are written in their own language, so everyone can find theirs. */
    private languageOptions(): ComboOption[] {
        return [
            { value: '', label: _('System default') },
            { value: 'en', label: 'English' },
            { value: 'pt_BR', label: 'Português (Brasil)' },
            { value: 'pt', label: 'Português (Portugal)' },
            { value: 'es', label: 'Español' },
            { value: 'fr', label: 'Français' },
            { value: 'it', label: 'Italiano' },
            { value: 'ru', label: 'Русский' },
        ];
    }

    private layoutOptions(): ComboOption[] {
        return [
            // Layout names are never translated; only the explanation in parentheses is.
            { value: 'dwindle', label: `Dwindle (${_('spiral, Hyprland’s default')})` },
            { value: 'master', label: `Master (${_('one main window + stack')})` },
            { value: 'grid', label: 'Grid' },
            { value: 'columns', label: 'Columns' },
            { value: 'monocle', label: `Monocle (${_('one at a time, full screen')})` },
        ];
    }
}

export { DefaultsReset } from './defaults_reset/index.js';
