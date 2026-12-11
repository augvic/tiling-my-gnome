/**
 * CloseWindow — closes the focused window, like Hyprland's `killactive`
 * (asks the app to close; the app may still ask to save first).
 */
export class CloseWindow {
    execute(): void {
        const window = global.display.get_focus_window();
        if (window && window.can_close())
            window.delete(global.get_current_time());
    }
}
