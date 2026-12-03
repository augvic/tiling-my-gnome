import type Meta from 'gi://Meta';

import type { LayoutName } from '../../configuration/index.js';
import type { GridState } from '../layouts/index.js';

/** The windows tiled on one monitor of one workspace, in layout order. */
export interface TileGroup {
    readonly workspace: Meta.Workspace;
    readonly monitor: number;
    readonly windows: Meta.Window[];
    layout: LayoutName;
    masterRatio: number;
    /** Dwindle: share kept by the window at each index when its region splits. */
    readonly splits: number[];
    /** Master/columns: relative size of the window at each index within its row/column. */
    readonly weights: number[];
    /** Grid: resized proportions (null = even). */
    grid: GridState | null;
}

/** Values a freshly created group starts with. */
export interface TileGroupDefaults {
    readonly layout: LayoutName;
    readonly masterRatio: number;
}

/**
 * TileGroups — the tiling state: one ordered window list per
 * (workspace, monitor), plus which group each window belongs to.
 */
export class TileGroups {
    private readonly groups = new Map<Meta.Workspace, Map<number, TileGroup>>();
    private readonly membership = new Map<Meta.Window, TileGroup>();

    get(workspace: Meta.Workspace, monitor: number, defaults: TileGroupDefaults): TileGroup {
        let byMonitor = this.groups.get(workspace);
        if (!byMonitor) {
            byMonitor = new Map();
            this.groups.set(workspace, byMonitor);
        }
        let group = byMonitor.get(monitor);
        if (!group) {
            group = { workspace, monitor, windows: [], splits: [], weights: [], grid: null, ...defaults };
            byMonitor.set(monitor, group);
        }
        return group;
    }

    groupOf(window: Meta.Window): TileGroup | undefined {
        return this.membership.get(window);
    }

    has(window: Meta.Window): boolean {
        return this.membership.has(window);
    }

    insert(window: Meta.Window, group: TileGroup, index: number): void {
        this.remove(window);
        const at = Math.max(0, Math.min(index, group.windows.length));
        group.windows.splice(at, 0, window);
        this.membership.set(window, group);
    }

    remove(window: Meta.Window): TileGroup | undefined {
        const group = this.membership.get(window);
        if (!group)
            return undefined;
        const index = group.windows.indexOf(window);
        if (index >= 0)
            group.windows.splice(index, 1);
        this.membership.delete(window);
        return group;
    }

    /** Exchanges two windows' slots, even across groups. */
    swap(first: Meta.Window, second: Meta.Window): void {
        const firstGroup = this.membership.get(first);
        const secondGroup = this.membership.get(second);
        if (!firstGroup || !secondGroup)
            return;
        const firstIndex = firstGroup.windows.indexOf(first);
        const secondIndex = secondGroup.windows.indexOf(second);
        firstGroup.windows[firstIndex] = second;
        secondGroup.windows[secondIndex] = first;
        this.membership.set(first, secondGroup);
        this.membership.set(second, firstGroup);
    }

    move(window: Meta.Window, index: number): void {
        const group = this.membership.get(window);
        if (group)
            this.insert(window, group, index);
    }

    all(): TileGroup[] {
        return [...this.groups.values()].flatMap(byMonitor => [...byMonitor.values()]);
    }

    forWorkspace(workspace: Meta.Workspace): TileGroup[] {
        return [...(this.groups.get(workspace)?.values() ?? [])];
    }

    windows(): Meta.Window[] {
        return [...this.membership.keys()];
    }

    /** Forgets groups of workspaces that no longer exist. */
    prune(existing: readonly Meta.Workspace[]): void {
        for (const [workspace, byMonitor] of this.groups) {
            if (existing.includes(workspace))
                continue;
            for (const group of byMonitor.values()) {
                for (const window of group.windows)
                    this.membership.delete(window);
            }
            this.groups.delete(workspace);
        }
    }

    clear(): void {
        this.groups.clear();
        this.membership.clear();
    }
}
