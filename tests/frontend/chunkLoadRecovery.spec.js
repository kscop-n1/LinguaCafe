import { describe, expect, it, vi } from 'vitest';
import { installChunkLoadRecovery } from '../../resources/js/chunkLoadRecovery';

function createFakes(currentLocation = { pathname: '/books/3', search: '?a=1', hash: '#x' }) {
    const hooks = { before: [], after: [] };
    const router = {
        beforeEach: (hook) => hooks.before.push(hook),
        afterEach: (hook) => hooks.after.push(hook),
    };
    const store = new Map();
    const win = new EventTarget();
    win.location = { ...currentLocation, assign: vi.fn() };
    win.sessionStorage = {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key),
    };

    installChunkLoadRecovery(router, win);

    return {
        win,
        store,
        navigate: (fullPath) => hooks.before.forEach((hook) => hook({ fullPath })),
        finish: (fullPath, failure) => hooks.after.forEach((hook) => hook({ fullPath }, {}, failure)),
        preloadError() {
            const event = new Event('vite:preloadError', { cancelable: true });
            win.dispatchEvent(event);
            return event;
        },
    };
}

describe('chunk load recovery', () => {
    it('reloads the page being opened once and cancels the error', () => {
        const { win, navigate, preloadError } = createFakes();

        navigate('/books');
        const event = preloadError();

        expect(win.location.assign).toHaveBeenCalledTimes(1);
        expect(win.location.assign).toHaveBeenCalledWith('/books');
        expect(event.defaultPrevented).toBe(true);
    });

    it('does not reload again for the same target, so there is no reload loop', () => {
        const { win, navigate, preloadError } = createFakes();

        navigate('/books');
        preloadError();
        const second = preloadError();

        expect(win.location.assign).toHaveBeenCalledTimes(1);
        expect(second.defaultPrevented).toBe(false);
    });

    it('allows a later recovery after a successful navigation to the same target', () => {
        const { win, navigate, finish, preloadError } = createFakes();

        navigate('/books');
        preloadError();
        navigate('/books');
        finish('/books');
        navigate('/books');
        preloadError();

        expect(win.location.assign).toHaveBeenCalledTimes(2);
    });

    it('keeps the guard when the navigation finished with a failure', () => {
        const { win, navigate, finish, preloadError } = createFakes();

        navigate('/books');
        preloadError();
        finish('/books', new Error('navigation failure'));
        preloadError();

        expect(win.location.assign).toHaveBeenCalledTimes(1);
    });

    it('targets the current location when no navigation is pending', () => {
        const { win, preloadError } = createFakes();

        preloadError();

        expect(win.location.assign).toHaveBeenCalledWith('/books/3?a=1#x');
    });

    it('targets the current location again once the pending navigation completed', () => {
        const { win, navigate, finish, preloadError } = createFakes();

        navigate('/books');
        finish('/books');
        preloadError();

        expect(win.location.assign).toHaveBeenCalledWith('/books/3?a=1#x');
    });

    it('does not reload when sessionStorage cannot guard against a loop', () => {
        const { win, navigate, preloadError } = createFakes();
        win.sessionStorage.setItem = () => {
            throw new Error('storage disabled');
        };

        navigate('/books');
        const event = preloadError();

        expect(win.location.assign).not.toHaveBeenCalled();
        expect(event.defaultPrevented).toBe(false);
    });
});
