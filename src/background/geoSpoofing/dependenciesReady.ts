/**
 * Resolves {@link geoSpoofingDependenciesReady}. Replaced with the promise
 * resolver on module evaluation.
 */
let resolveDependenciesReady: () => void = () => {};

/**
 * Settles once the modules the geo-spoofing decision depends on have been
 * initialized: connectivity, settings and the stored non-routable list.
 * Exclusions and locations are read lazily from storage on first use and
 * never wait for the network. The gate opens before the network-bound init
 * steps (fallback API, update service).
 *
 * Content scripts can ask for a decision while the service worker is still
 * starting; answering earlier would wrongly report "do not spoof" and leak
 * the real position.
 */
export const geoSpoofingDependenciesReady = new Promise<void>((resolve) => {
    resolveDependenciesReady = resolve;
});

/**
 * Marks the geo-spoofing dependencies as ready. Called right after
 * `settings.init()` and `nonRoutable.load()`, and again from the `finally`
 * of the background init chain, so a failing init step does not leave the requests waiting forever.
 */
export const markGeoSpoofingDependenciesReady = (): void => {
    resolveDependenciesReady();
};
