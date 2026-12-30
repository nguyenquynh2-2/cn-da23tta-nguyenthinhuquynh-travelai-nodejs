(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelRandom = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function createRandom(seed) {
        let state = Number(seed) >>> 0;
        return () => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
    }

    function hashSeed(value) {
        let hash = 2166136261;
        for (const character of String(value)) {
            hash ^= character.charCodeAt(0);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }

    return { createRandom, hashSeed };
}));
