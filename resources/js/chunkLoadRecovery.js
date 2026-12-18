// Route components are loaded on demand. A tab that stays open across an
// upgrade asks for chunk files whose hashed names no longer exist, and Vite
// reports that with a cancelable `vite:preloadError` event. Reload the page
// the user was opening once, so the new build is fetched, instead of leaving a
// blank view. A sessionStorage marker per target prevents a reload loop when
// the chunk is still missing after the reload.
const storageKey = (target) => `linguacafe:chunk-reload:${target}`;

export function installChunkLoadRecovery(router, win = window) {
    let pendingTarget = null;

    router.beforeEach((to) => {
        pendingTarget = to.fullPath;
    });

    router.afterEach((to, from, failure) => {
        if (failure) {
            return;
        }

        pendingTarget = null;

        try {
            win.sessionStorage.removeItem(storageKey(to.fullPath));
        } catch (error) {
            // sessionStorage is unavailable; reloads are never attempted then.
        }
    });

    win.addEventListener('vite:preloadError', (event) => {
        const { pathname, search, hash } = win.location;
        const target = pendingTarget || pathname + search + hash;
        const key = storageKey(target);

        try {
            if (win.sessionStorage.getItem(key)) {
                return;
            }

            win.sessionStorage.setItem(key, '1');
        } catch (error) {
            return;
        }

        event.preventDefault();
        win.location.assign(target);
    });
}
