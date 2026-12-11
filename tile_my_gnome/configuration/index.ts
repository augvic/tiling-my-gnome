import type { Gradient, GradientParser } from '../gradient_parser/index.js';
import type { Logger } from '../logger/index.js';

export const LAYOUT_NAMES = ['dwindle', 'master', 'grid', 'columns', 'monocle'] as const;
export type LayoutName = (typeof LAYOUT_NAMES)[number];

export const MASTER_ORIENTATIONS = ['left', 'right', 'top', 'bottom', 'center'] as const;
export type MasterOrientation = (typeof MASTER_ORIENTATIONS)[number];

export const NEW_WINDOW_POSITIONS = ['after-focused', 'end', 'start'] as const;
export type NewWindowPosition = (typeof NEW_WINDOW_POSITIONS)[number];

/** A snapshot of every setting the shell side needs, read once per change. */
export interface TilingConfiguration {
    readonly tilingEnabled: boolean;
    readonly showPanelIcon: boolean;
    /** '' follows the system language. */
    readonly language: string;
    readonly defaultLayout: LayoutName;
    readonly newWindowPosition: NewWindowPosition;
    readonly focusNewWindows: boolean;
    readonly dragToSwap: boolean;
    readonly floatDialogs: boolean;
    readonly floatingApps: readonly string[];

    readonly gapsInner: number;
    readonly gapsOuter: number;
    readonly smartGaps: boolean;

    readonly masterRatio: number;
    readonly masterCount: number;
    readonly masterOrientation: MasterOrientation;
    readonly newWindowIsMaster: boolean;
    readonly dwindleSplitRatio: number;
    readonly dwindleSplitWidthMultiplier: number;
    readonly ratioStep: number;

    readonly animationsEnabled: boolean;
    readonly animationDuration: number;

    readonly borderEnabled: boolean;
    readonly borderSize: number;
    readonly borderRadius: number;
    readonly borderRadiusAuto: boolean;
    readonly activeBorder: Gradient;
    readonly inactiveBorder: Gradient;
    readonly borderOnFloating: boolean;
    readonly borderAnimation: boolean;
    readonly borderAnimationSpeed: number;
    readonly activeOpacity: number;
    readonly inactiveOpacity: number;
}

/** The subset of Gio.Settings this component reads and writes (abstract contract, §8). */
export interface SettingsSource {
    get_boolean(key: string): boolean;
    get_int(key: string): number;
    get_double(key: string): number;
    get_string(key: string): string;
    get_strv(key: string): string[];
    set_boolean(key: string, value: boolean): boolean;
    connect(signal: 'changed', callback: (source: SettingsSource, key: string) => void): number;
    disconnect(id: number): void;
}

export type ConfigurationListener = (configuration: TilingConfiguration, key: string) => void;

const FALLBACK_ACTIVE = 'rgba(33ccffee) rgba(00ff99ee) 45deg';
const FALLBACK_INACTIVE = 'rgba(595959aa)';

/**
 * Configuration — owns the extension's settings: reads them into a typed
 * snapshot, re-reads on every change and tells listeners what changed.
 */
export class Configuration {
    private snapshot: TilingConfiguration;
    private readonly listeners: ConfigurationListener[] = [];
    private readonly changedId: number;

    constructor(
        private readonly settings: SettingsSource,
        private readonly gradientParser: GradientParser,
        private readonly logger: Logger,
    ) {
        this.snapshot = this.read();
        this.changedId = this.settings.connect('changed', (_source, key) => {
            this.snapshot = this.read();
            for (const listener of this.listeners)
                listener(this.snapshot, key);
        });
    }

    get current(): TilingConfiguration {
        return this.snapshot;
    }

    onChanged(listener: ConfigurationListener): void {
        this.listeners.push(listener);
    }

    setTilingEnabled(enabled: boolean): void {
        this.settings.set_boolean('tiling-enabled', enabled);
    }

    destroy(): void {
        this.settings.disconnect(this.changedId);
        this.listeners.length = 0;
    }

    private read(): TilingConfiguration {
        const s = this.settings;
        return {
            tilingEnabled: s.get_boolean('tiling-enabled'),
            showPanelIcon: s.get_boolean('show-panel-icon'),
            language: s.get_string('language'),
            defaultLayout: this.choice(s.get_string('default-layout'), LAYOUT_NAMES, 'dwindle'),
            newWindowPosition: this.choice(s.get_string('new-window-position'), NEW_WINDOW_POSITIONS, 'after-focused'),
            focusNewWindows: s.get_boolean('focus-new-windows'),
            dragToSwap: s.get_boolean('drag-to-swap'),
            floatDialogs: s.get_boolean('float-dialogs'),
            floatingApps: s.get_strv('floating-apps').map(app => app.trim().toLowerCase()).filter(app => app.length > 0),

            gapsInner: s.get_int('gaps-inner'),
            gapsOuter: s.get_int('gaps-outer'),
            smartGaps: s.get_boolean('smart-gaps'),

            masterRatio: s.get_double('master-ratio'),
            masterCount: s.get_int('master-count'),
            masterOrientation: this.choice(s.get_string('master-orientation'), MASTER_ORIENTATIONS, 'left'),
            newWindowIsMaster: s.get_boolean('new-window-is-master'),
            dwindleSplitRatio: s.get_double('dwindle-split-ratio'),
            dwindleSplitWidthMultiplier: s.get_double('dwindle-split-width-multiplier'),
            ratioStep: s.get_double('ratio-step'),

            animationsEnabled: s.get_boolean('animations-enabled'),
            animationDuration: s.get_int('animation-duration'),

            borderEnabled: s.get_boolean('border-enabled'),
            borderSize: s.get_int('border-size'),
            borderRadius: s.get_int('border-radius'),
            borderRadiusAuto: s.get_boolean('border-radius-auto'),
            activeBorder: this.gradient('active-border', FALLBACK_ACTIVE),
            inactiveBorder: this.gradient('inactive-border', FALLBACK_INACTIVE),
            borderOnFloating: s.get_boolean('border-on-floating'),
            borderAnimation: s.get_boolean('border-animation'),
            borderAnimationSpeed: s.get_double('border-animation-speed'),
            activeOpacity: s.get_double('active-opacity'),
            inactiveOpacity: s.get_double('inactive-opacity'),
        };
    }

    private gradient(key: string, fallback: string): Gradient {
        try {
            return this.gradientParser.parse(this.settings.get_string(key));
        } catch (error) {
            this.logger.error(`Invalid gradient in "${key}", using the default`, error);
            return this.gradientParser.parse(fallback);
        }
    }

    private choice<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
        return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
    }
}
