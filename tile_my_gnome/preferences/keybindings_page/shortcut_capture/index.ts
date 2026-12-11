import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import { _ } from '../../../translator/index.js';

/**
 * ShortcutCapture — a dialog that records the next key combination and
 * stores it in a keybinding key. Esc cancels, Backspace disables.
 */
export class ShortcutCapture {
    constructor(private readonly settings: Gio.Settings) {}

    open(parent: Gtk.Widget, key: string, title: string): void {
        const dialog = new Adw.AlertDialog({
            heading: title,
            body: _('Press the new key combination.\nEsc cancels · Backspace disables the shortcut.'),
        });
        dialog.add_response('cancel', _('Cancel'));

        // Let the shell pass Super/Alt combinations to us while recording.
        const surface = parent.get_root()?.get_surface();
        const toplevel = surface instanceof Gdk.Toplevel ? surface : null;
        toplevel?.inhibit_system_shortcuts(null);
        dialog.connect('closed', () => toplevel?.restore_system_shortcuts());

        const controller = new Gtk.EventControllerKey();
        controller.set_propagation_phase(Gtk.PropagationPhase.CAPTURE);
        controller.connect('key-pressed', (_controller, keyval, keycode, state) => {
            const modifiers = (state & Gtk.accelerator_get_default_mod_mask()) as Gdk.ModifierType;
            const key_ = Gdk.keyval_to_lower(keyval);

            if (modifiers === 0 && key_ === Gdk.KEY_Escape) {
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            if (modifiers === 0 && key_ === Gdk.KEY_BackSpace) {
                this.settings.set_strv(key, []);
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            if (!Gtk.accelerator_valid(key_, modifiers))
                return Gdk.EVENT_STOP;

            this.settings.set_strv(key, [Gtk.accelerator_name_with_keycode(null, key_, keycode, modifiers)]);
            dialog.close();
            return Gdk.EVENT_STOP;
        });
        dialog.add_controller(controller);
        dialog.present(parent);
    }
}
