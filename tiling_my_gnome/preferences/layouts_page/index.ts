import Adw from 'gi://Adw';

import { _ } from '../../translator/index.js';

import type { RowFactory } from '../row_factory/index.js';

const RATIO = { min: 0.1, max: 0.9, step: 0.05, digits: 2 } as const;

/** LayoutsPage — the tunables of the master and dwindle layouts. */
export class LayoutsPage {
    constructor(private readonly rows: RowFactory) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: _('Layouts'), icon_name: 'view-dual-symbolic' });
        const r = this.rows;

        page.add(r.group('Dwindle',
            _('2 windows: left | right. 3 windows: one on the whole left side, two stacked on the right. Each new window splits the space of the previous one.'), [
                r.spinRow('dwindle-split-ratio', _('First split ratio'), _('Share of the screen taken by the first window'), RATIO),
                r.spinRow('dwindle-split-width-multiplier', _('Width multiplier'),
                    _('Splits side by side when width > height × this value; otherwise splits top/bottom'),
                    { min: 0.1, max: 4, step: 0.1, digits: 1 }),
            ]));

        page.add(r.group('Master', _('One (or more) main window takes a fixed area; the others stack beside it.'), [
            r.comboRow('master-orientation', _('Master area position'), '', [
                { value: 'left', label: _('Left') },
                { value: 'right', label: _('Right') },
                { value: 'top', label: _('Top') },
                { value: 'bottom', label: _('Bottom') },
                { value: 'center', label: _('Center (stack on both sides)') },
            ]),
            r.spinRow('master-ratio', _('Master area ratio'), '', RATIO),
            r.spinRow('master-count', _('Windows in the master area'), '', { min: 1, max: 10, step: 1, digits: 0 }),
            r.switchRow('new-window-is-master', _('New window becomes master')),
        ]));

        page.add(r.group(_('Resizing'),
            _('Drag the gap between two windows with the mouse: one grows and its neighbor shrinks. The grow/shrink shortcuts do the same with the focused window.'), [
                r.spinRow('ratio-step', _('Shortcut step'), _('Share of the screen per shortcut press'),
                    { min: 0.01, max: 0.3, step: 0.01, digits: 2 }),
            ]));
        return page;
    }
}
