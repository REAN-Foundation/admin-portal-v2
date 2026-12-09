export interface ResolvedDateRange {
	from: string; // YYYY-MM-DD, inclusive
	to: string; // YYYY-MM-DD, inclusive
}

const toDateString = (date: Date): string => date.toISOString().split('T')[0];

const addDays = (dateStr: string, days: number): string => {
	const date = new Date(`${dateStr}T00:00:00.000Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return toDateString(date);
};

const pad2 = (n: number): string => n.toString().padStart(2, '0');

export const toWorkflowServiceEndDate = (to: string): string => addDays(to, 1);

export const resolveDateRange = (
	range: string,
	startDate?: string,
	endDate?: string
): ResolvedDateRange => {
	const today = toDateString(new Date());
	const [year, month] = today.split('-').map(Number);

	switch (range) {
		case 'today':
			return { from: today, to: today };

		case 'last7days':
			return { from: addDays(today, -6), to: today };

		case 'last30days':
			return { from: addDays(today, -29), to: today };

		case 'thisMonth':
			return { from: `${year}-${pad2(month)}-01`, to: today };

		case 'lastMonth': {
			const prevMonth = month === 1 ? 12 : month - 1;
			const prevYear = month === 1 ? year - 1 : year;
			const lastDayOfPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
			return {
				from: `${prevYear}-${pad2(prevMonth)}-01`,
				to: `${prevYear}-${pad2(prevMonth)}-${pad2(lastDayOfPrevMonth)}`
			};
		}

		case 'yearToDate':
			return { from: `${year}-01-01`, to: today };

		case 'lastYear':
			return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };

		case 'custom':
			return { from: startDate || today, to: endDate || today };

		default:
			return { from: `${year}-01-01`, to: today };
	}
};
