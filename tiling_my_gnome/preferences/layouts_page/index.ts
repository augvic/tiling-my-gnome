import Adw from 'gi://Adw';

import type { RowFactory } from '../row_factory/index.js';

const RATIO = { min: 0.1, max: 0.9, step: 0.05, digits: 2 } as const;

/** LayoutsPage — the tunables of the master and dwindle layouts. */
export class LayoutsPage {
    constructor(private readonly rows: RowFactory) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: 'Layouts', icon_name: 'view-dual-symbolic' });
        const r = this.rows;

        page.add(r.group('Dwindle',
            '2 janelas: esquerda | direita. 3 janelas: uma na lateral esquerda inteira, duas empilhadas à direita. '
            + 'Cada nova janela divide o espaço da anterior.', [
                r.spinRow('dwindle-split-ratio', 'Proporção da primeira divisão', 'Parte da tela ocupada pela primeira janela', RATIO),
                r.spinRow('dwindle-split-width-multiplier', 'Multiplicador de largura',
                    'Divide lado a lado quando largura > altura × este valor; senão divide em cima/embaixo',
                    { min: 0.1, max: 4, step: 0.1, digits: 1 }),
            ]));

        page.add(r.group('Master', 'Uma (ou mais) janela principal ocupa uma área fixa; as demais se empilham ao lado.', [
            r.comboRow('master-orientation', 'Posição da área master', '', [
                { value: 'left', label: 'Esquerda' },
                { value: 'right', label: 'Direita' },
                { value: 'top', label: 'Em cima' },
                { value: 'bottom', label: 'Embaixo' },
                { value: 'center', label: 'Centro (pilha dos dois lados)' },
            ]),
            r.spinRow('master-ratio', 'Proporção da área master', '', RATIO),
            r.spinRow('master-count', 'Janelas na área master', '', { min: 1, max: 10, step: 1, digits: 0 }),
            r.switchRow('new-window-is-master', 'Nova janela vira master'),
        ]));

        page.add(r.group('Redimensionar',
            'Arraste com o mouse a borda entre duas janelas: uma cresce e a vizinha diminui. '
            + 'Os atalhos de aumentar/diminuir fazem o mesmo com a janela focada.', [
            r.spinRow('ratio-step', 'Passo do atalho', 'Fração da tela por toque no atalho', { min: 0.01, max: 0.3, step: 0.01, digits: 2 }),
        ]));
        return page;
    }
}
