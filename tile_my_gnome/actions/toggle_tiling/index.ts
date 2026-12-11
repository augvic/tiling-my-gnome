import type { Configuration } from '../../configuration/index.js';

/** ToggleTiling — flip the tiling-enabled setting (the Tiler reacts to the change). */
export class ToggleTiling {
    constructor(private readonly configuration: Configuration) {}

    execute(): void {
        this.configuration.setTilingEnabled(!this.configuration.current.tilingEnabled);
    }
}
