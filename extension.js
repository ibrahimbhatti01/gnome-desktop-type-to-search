import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class DesktopTypeToSearch {
    enable() {
        this._handlerId = global.stage.connect('key-press-event', this._onKeyPress.bind(this));
    }

    disable() {
        if (this._handlerId) {
            global.stage.disconnect(this._handlerId);
            this._handlerId = null;
        }
        if (this._timeoutId) {
            GLib.Source.remove(this._timeoutId);
            this._timeoutId = null;
        }
    }

    _getSearchEntry() {
        return Main.overview.searchEntry ??
            Main.overview._overview?.controls?._searchEntry ??
            null;
    }

    _isSafeToTrigger(event) {
        // 1. Skip if Overview is already open or screen is locked
        if (Main.overview.visible || Main.sessionMode.isLocked)
            return false;

        // 2. Skip if any system modal, popup menu, or quick settings is open
        if (Main.modalCount > 0)
            return false;

        // 3. Skip if an application window is focused
        if (global.display.get_focus_window() !== null)
            return false;

        // 4. Skip if an internal shell text field (e.g., desktop icon rename) has focus
        const keyFocus = global.stage.get_key_focus();
        if (keyFocus instanceof Clutter.Text || keyFocus instanceof St.Entry)
            return false;

        // 5. Skip if Ctrl, Alt, or Super modifiers are held
        const state = event.get_state();
        const blockedModifiers =
            Clutter.ModifierType.CONTROL_MASK |
            Clutter.ModifierType.MOD1_MASK |
            Clutter.ModifierType.SUPER_MASK;
        if (state & blockedModifiers)
            return false;

        // 6. Require a valid printable non-space character
        const unicode = event.get_key_unicode();
        if (!unicode || unicode.trim().length === 0)
            return false;

        // Filter out control characters (Enter, Tab, Escape, Backspace, Delete)
        if (unicode.charCodeAt(0) < 32 || unicode.charCodeAt(0) === 127)
            return false;

        return true;
    }

    _onKeyPress(_actor, event) {
        try {
            if (!this._isSafeToTrigger(event))
                return Clutter.EVENT_PROPAGATE;

            const char = event.get_key_unicode();
            const searchEntry = this._getSearchEntry();
            if (!searchEntry)
                return Clutter.EVENT_PROPAGATE;

            Main.overview.show();

            // Defer focus slightly so Overview initialization doesn't swallow the first character
            if (this._timeoutId)
                GLib.Source.remove(this._timeoutId);

            this._timeoutId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                this._timeoutId = null;
                const currentText = searchEntry.get_text() || '';
                searchEntry.set_text(currentText + char);
                searchEntry.grab_key_focus();
                if (searchEntry.clutter_text)
                    searchEntry.clutter_text.set_cursor_position(-1);
                return GLib.SOURCE_REMOVE;
            });

            return Clutter.EVENT_STOP;
        } catch (_e) {
            return Clutter.EVENT_PROPAGATE;
        }
    }
}
