// Extract submitted modal fields by their custom_id.
export function getModalFields(components) {
    const fields = {};

    function processComponent(component) {
        if (!component || typeof component !== 'object') return;

        if (component.custom_id) {
            fields[component.custom_id] = component;
        }

        if (component.component) {
            processComponent(component.component);
        }

        if (Array.isArray(component.components)) {
            component.components.forEach(processComponent);
        }
    }

    components.forEach(processComponent);
    return fields;
}

// Convert XP input to an integer.
export function parseXP(value) {
    const cleaned = String(value ?? '').replace(/\D/g, '');

    if (!cleaned) {
        throw new Error('XP must contain a valid integer.');
    }

    const result = Number(cleaned);

    if (!Number.isSafeInteger(result)) {
        throw new Error('XP is outside the supported integer range.');
    }

    return result;
}

// Convert Gold input to a number rounded to two decimal places.
export function parseGold(value) {
    const raw = String(value ?? '').trim();

    if (!raw) return '';

    // Remove thousands separators and non-numeric characters.
    let cleaned = raw.replace(/,/g, '').replace(/[^\d.]/g, '');

    // Keep only the first decimal point.
    const decimalIndex = cleaned.indexOf('.');
    if (decimalIndex !== -1) {
        cleaned =
            cleaned.slice(0, decimalIndex + 1) +
            cleaned.slice(decimalIndex + 1).replace(/\./g, '');
    }

    if (!cleaned || cleaned === '.') {
        throw new Error('Gold must contain a valid number.');
    }

    const result = Number(cleaned);

    if (!Number.isFinite(result)) {
        throw new Error('Gold must contain a valid number.');
    }

    return Number(result.toFixed(2));
}

// Remove control characters and excess whitespace while preserving
// line breaks between magic items.
export function sanitizeMagicItems(value) {
    return String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .join('\n')
        .slice(0, 300);
}