import Adw from 'gi://Adw';

import type { RowFactory } from '../row_factory/index.js';

export const LAYOUT_OPTIONS = [
    { value: 'dwindle', label: 'Dwindle (espiral, padrão do Hyprland)' },
    { value: 'master', label: 'Master (uma principal + pilha)' },
    { value: 'grid', label: 'Grade' },
    { value: 'columns', label: 'Colunas' },
    { value: 'monocle', label: 'Monocle (uma por vez, tela cheia)' },
] as const;

/** GeneralPage — tiling on/off, default layout, new-window behavior and gaps. */
export class GeneralPage {
    constructor(private readonly rows: RowFactory) {}

    build(): Adw.PreferencesPage {
        const page = new Adw.PreferencesPage({ title: 'Geral', icon_name: 'view-grid-symbolic' });
        const r = this.rows;

        page.add(r.group('Tiling', 'As janelas se organizam sozinhas conforme o layout de cada área de trabalho.', [
            r.switchRow('tiling-enabled', 'Organizar janelas automaticamente'),
            r.switchRow('show-panel-icon', 'Ícone na barra superior', 'Menu para ligar/desligar o tiling e abrir estas configurações'),
            r.comboRow('default-layout', 'Layout padrão', 'Usado em toda área de trabalho; troque por área com o atalho de ciclo', LAYOUT_OPTIONS),
            r.comboRow('new-window-position', 'Posição da nova janela', 'Onde uma janela recém-aberta entra na ordem do layout', [
                { value: 'after-focused', label: 'Depois da janela focada' },
                { value: 'end', label: 'No final' },
                { value: 'start', label: 'No início' },
            ]),
            r.switchRow('focus-new-windows', 'Focar janelas novas'),
            r.switchRow('drag-to-swap', 'Arrastar para trocar', 'Soltar uma janela sobre outra troca as duas de lugar'),
        ]));

        page.add(r.group('Espaçamento (gaps)', '', [
            r.spinRow('gaps-inner', 'Entre janelas', 'Distância entre duas janelas vizinhas, em pixels',
                { min: 0, max: 200, step: 1, digits: 0 }),
            r.spinRow('gaps-outer', 'Bordas da tela', 'Distância entre as janelas e as bordas da tela, em pixels',
                { min: 0, max: 200, step: 1, digits: 0 }),
            r.switchRow('smart-gaps', 'Gaps inteligentes', 'Sem gaps e sem borda quando há uma única janela'),
        ]));
        page.add(r.group('Animações',
            'Janelas novas surgem já no lugar delas (crescendo e aparecendo), e as demais deslizam até a nova posição '
            + 'quando o layout muda: abrir, fechar, minimizar, trocar, redimensionar.', [
            r.switchRow('animations-enabled', 'Animar janelas'),
            r.spinRow('animation-duration', 'Duração', 'Em milissegundos', { min: 50, max: 1000, step: 10, digits: 0 }),
        ]));
        return page;
    }
}
