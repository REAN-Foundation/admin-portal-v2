const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

export const LONG_TEXT_LENGTH = 60;

export const isEmpty = (value: unknown): boolean =>
	value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export const isPrimitive = (value: unknown): boolean => value === null || typeof value !== 'object';

export const isLatLong = (value: unknown): value is { Latitude: unknown; Longitude: unknown } =>
	isPlainObject(value) && 'Latitude' in value && 'Longitude' in value;

// A value is "complex" when the table cell can't show it in full: objects, arrays, long text.
export const isComplex = (value: unknown): boolean => {
	if (isEmpty(value) || isLatLong(value)) return false;
	if (typeof value === 'object') return true;
	return typeof value === 'string' && value.length > LONG_TEXT_LENGTH;
};

export const humanizeKey = (key: string): string => {
	const allUpper = key === key.toUpperCase();
	return key
		.replace(/[_-]+/g, ' ')
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
		.trim()
		.split(/\s+/)
		.map((word) =>
			allUpper
				? word.charAt(0) + word.slice(1).toLowerCase()
				: word.charAt(0).toUpperCase() + word.slice(1)
		)
		.join(' ');
};

export const formatPrimitive = (value: unknown): string => {
	if (value === null || value === undefined || value === '') return '—';
	if (typeof value === 'boolean') return value ? 'Yes' : 'No';
	if (typeof value === 'string' && ISO_DATE_TIME.test(value)) {
		const date = new Date(value);
		if (!Number.isNaN(date.getTime())) return date.toLocaleString();
	}
	return String(value);
};

export const summarizeValue = (value: unknown): string => {
	if (isEmpty(value)) return '—';
	if (isLatLong(value)) return `${value.Latitude}, ${value.Longitude}`;

	if (Array.isArray(value)) {
		if (value.every(isPrimitive)) {
			const joined = value.map(formatPrimitive).join(', ');
			return joined.length <= LONG_TEXT_LENGTH ? joined : `${value.length} items`;
		}
		return `${value.length} item${value.length === 1 ? '' : 's'}`;
	}

	if (isPlainObject(value)) {
		const entries = Object.entries(value).filter(([, v]) => !isEmpty(v));
		if (entries.length === 0) return '—';
		const simple = entries.filter(([, v]) => isPrimitive(v));
		if (simple.length === 0) return `${entries.length} field${entries.length === 1 ? '' : 's'}`;
		const preview = simple
			.slice(0, 2)
			.map(([k, v]) => `${humanizeKey(k)}: ${truncate(formatPrimitive(v), 24)}`)
			.join(' · ');
		const more = entries.length - Math.min(simple.length, 2);
		return more > 0 ? `${preview} +${more} more` : preview;
	}

	return truncate(formatPrimitive(value), LONG_TEXT_LENGTH);
};

export const toCopyText = (value: unknown): string =>
	typeof value === 'string' ? value : JSON.stringify(value, null, 2);

export const tableColumnsFor = (items: unknown[]): string[] | null => {
	if (items.length === 0 || !items.every(isPlainObject)) return null;
	const columns: string[] = [];
	for (const item of items as Record<string, unknown>[]) {
		for (const [key, v] of Object.entries(item)) {
			if (!isPrimitive(v) && !isLatLong(v)) return null;
			if (!columns.includes(key)) columns.push(key);
		}
	}
	return columns.length > 0 && columns.length <= 8 ? columns : null;
};

const truncate = (text: string, max: number): string =>
	text.length > max ? `${text.slice(0, max - 1)}…` : text;
