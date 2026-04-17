const STORAGE_KEY = 'flashcards-app-state';
const STORAGE_VERSION = 1;

function safeParse(value) {
    if (typeof value !== 'string') {
        return null;
    }

    try {
        return JSON.parse(value);
    } catch (error) {
        return null;
    }
}

function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = safeParse(raw);

    if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.version !== STORAGE_VERSION ||
        !parsed.state ||
        typeof parsed.state !== 'object'
    ) {
        return null;
    }

    return parsed.state;
}

function saveState(state) {
    const payload = {
        version: STORAGE_VERSION,
        state
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export { loadState, saveState };
