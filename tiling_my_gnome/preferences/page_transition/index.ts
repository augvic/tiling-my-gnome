import Adw from 'gi://Adw';

/** How long the page being left takes to fade out, in milliseconds. */
const FADE_OUT_MS = 160;
/** How long the page switched to takes to fade in, in milliseconds. */
const FADE_IN_MS = 280;

/**
 * PageTransition — switching tabs fades the current page out, then the new
 * one in: the view stack behind the tabs has no transitions of its own.
 *
 * The stack switches the page at once, so the switch is held back: the old
 * page comes back, fades out, and only then gives way to the new one (its tab
 * stays selected that long). A click on another tab meanwhile retargets the
 * switch. Adw plays no animation when the system asks for reduced motion, and
 * the switch is then immediate.
 */
export class PageTransition {
    /** The page last shown for good (the one fading out during a switch). */
    private shown: Adw.PreferencesPage | null = null;
    /** The page asked for, while the shown one fades out. */
    private target: Adw.PreferencesPage | null = null;
    private animation: Adw.TimedAnimation | null = null;
    /** Set while the pages are being replaced: no transition then. */
    private quiet = false;
    /**
     * The page this class just switched to itself. The window tells of that
     * switch like of any other, and not always right away (a switch made while
     * it is still telling of the previous one comes after): it is not a request.
     */
    private own: Adw.PreferencesPage | null = null;

    /** Animates every tab switch of `window`; `onShown` runs once a new page is up. */
    attach(window: Adw.PreferencesWindow, onShown: (page: Adw.PreferencesPage) => void): void {
        this.shown = window.get_visible_page();
        window.connect('notify::visible-page', () => {
            if (this.quiet)
                return;
            if (this.own && window.get_visible_page() === this.own) {
                this.own = null;
                return;
            }
            this.onRequested(window, onShown);
        });
    }

    /** Runs `change` (e.g. replacing every page) with no transition. */
    without(window: Adw.PreferencesWindow, change: () => void): void {
        this.stop();
        this.target = null;
        this.own = null;
        this.quiet = true;
        try {
            change();
        } finally {
            this.quiet = false;
        }
        this.shown = window.get_visible_page();
        this.shown?.set_opacity(1);
    }

    private onRequested(window: Adw.PreferencesWindow, onShown: (page: Adw.PreferencesPage) => void): void {
        const requested = window.get_visible_page();
        const shown = this.shown;
        if (!requested || requested === shown)
            return;
        if (!shown) {
            this.shown = requested;
            onShown(requested);
            return;
        }

        const fadingOut = this.target !== null;
        this.target = requested;
        this.setPage(window, shown);
        if (fadingOut)
            return; // The running fade-out ends in the new target.

        this.fade(window, shown, 0, FADE_OUT_MS, Adw.Easing.EASE_OUT_QUAD, () => {
            const next = this.target;
            this.target = null;
            if (!next)
                return;
            shown.set_opacity(1);
            next.set_opacity(0);
            this.setPage(window, next);
            this.shown = next;
            onShown(next);
            this.fade(window, next, 1, FADE_IN_MS, Adw.Easing.EASE_OUT_CUBIC, () => {});
        });
    }

    /**
     * Animates the opacity of `page` from where it is now to `to`. Starting
     * halfway (a fade cut short) takes the matching part of `duration`.
     */
    private fade(window: Adw.PreferencesWindow, page: Adw.PreferencesPage, to: number, duration: number,
        easing: Adw.Easing, done: () => void): void {
        this.stop();
        const from = page.get_opacity();
        const animation = new Adw.TimedAnimation({
            widget: window,
            value_from: from,
            value_to: to,
            duration: Math.round(duration * Math.abs(to - from)),
            easing,
            target: Adw.PropertyAnimationTarget.new(page, 'opacity'),
        });
        animation.connect('done', () => {
            if (this.animation !== animation)
                return;
            this.animation = null;
            done();
        });
        this.animation = animation;
        animation.play();
    }

    /** Stops the running fade where it is, without finishing it. */
    private stop(): void {
        const animation = this.animation;
        this.animation = null;
        animation?.pause();
    }

    private setPage(window: Adw.PreferencesWindow, page: Adw.PreferencesPage): void {
        this.own = page;
        window.set_visible_page(page);
    }
}
