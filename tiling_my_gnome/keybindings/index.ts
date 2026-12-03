import type Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import type {
    CloseWindow, CycleLayout, FocusDirection, PromoteMaster, ResizeRatio,
    Retile, SwapDirection, ToggleFloating, ToggleTiling,
} from '../actions/index.js';
import type { Logger } from '../logger/index.js';

/** The actions the shortcuts trigger, built by the composition root. */
export interface KeybindingActions {
    readonly closeWindow: CloseWindow;
    readonly focusDirection: FocusDirection;
    readonly swapDirection: SwapDirection;
    readonly toggleFloating: ToggleFloating;
    readonly cycleLayout: CycleLayout;
    readonly promoteMaster: PromoteMaster;
    readonly resizeRatio: ResizeRatio;
    readonly toggleTiling: ToggleTiling;
    readonly retile: Retile;
}

/**
 * Keybindings — the adapter between GNOME's shortcut system and the
 * actions. Its one job is the registration table: settings key → action.
 */
export class Keybindings {
    private readonly registered: string[] = [];

    constructor(
        private readonly settings: Gio.Settings,
        private readonly actions: KeybindingActions,
        private readonly logger: Logger,
    ) {}

    register(): void {
        const a = this.actions;
        const table: Record<string, () => void> = {
            'focus-left': () => a.focusDirection.execute('left'),
            'focus-right': () => a.focusDirection.execute('right'),
            'focus-up': () => a.focusDirection.execute('up'),
            'focus-down': () => a.focusDirection.execute('down'),
            'swap-left': () => a.swapDirection.execute('left'),
            'swap-right': () => a.swapDirection.execute('right'),
            'swap-up': () => a.swapDirection.execute('up'),
            'swap-down': () => a.swapDirection.execute('down'),
            'close-window': () => a.closeWindow.execute(),
            'toggle-floating': () => a.toggleFloating.execute(),
            'cycle-layout': () => a.cycleLayout.execute(),
            'promote-master': () => a.promoteMaster.execute(),
            'grow-ratio': () => a.resizeRatio.execute(1),
            'shrink-ratio': () => a.resizeRatio.execute(-1),
            'toggle-tiling': () => a.toggleTiling.execute(),
            'retile': () => a.retile.execute(),
        };

        for (const [name, run] of Object.entries(table)) {
            const added = Main.wm.addKeybinding(name, this.settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, () => {
                try {
                    run();
                } catch (error) {
                    this.logger.error(`Shortcut "${name}" failed`, error);
                }
            });
            if (added !== Meta.KeyBindingAction.NONE)
                this.registered.push(name);
            else
                this.logger.warn(`Shortcut "${name}" could not be registered (already in use?)`);
        }
    }

    destroy(): void {
        for (const name of this.registered)
            Main.wm.removeKeybinding(name);
        this.registered.length = 0;
    }
}
