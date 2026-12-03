// Test-only: lets the test script drive a throwaway nested shell via org.gnome.Shell.Eval.
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class Probe extends Extension {
    enable() {
        global.context.unsafe_mode = true;
        if (Main.overview.visible)
            Main.overview.hide();
    }
    disable() {
        global.context.unsafe_mode = false;
    }
}
