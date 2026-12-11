import { Chart, type ArcElement, type Plugin } from 'chart.js';
import { percentOfTotal } from '$lib/utils/chart.utils';

//////////////////////////////////////////////////////////////////////////
export interface PieCalloutOptions {
	textColor: string;
	formatValue: (value: number) => string;
	minPercent?: number;
}

export const PIE_CALLOUT_PADDING = { top: 36, bottom: 36, left: 120, right: 120 };

const FONT_SIZE = 12;
const LINE_OUT = 14; // radial part of the leader line
const LINE_ACROSS = 12; // horizontal part of the leader line
const TEXT_GAP = 4;
const LABEL_HEIGHT = FONT_SIZE * 2 + 6; // two text lines; minimum vertical distance between labels

interface Callout {
	right: boolean;
	startX: number;
	startY: number;
	elbowX: number;
	elbowY: number;
	color: string;
	name: string;
	detail: string;
}

// Push labels on one side of the pie apart so they don't overlap.
function spreadVertically(callouts: Callout[]) {
	callouts.sort((a, b) => a.elbowY - b.elbowY);
	for (let i = 1; i < callouts.length; i++) {
		const minY = callouts[i - 1].elbowY + LABEL_HEIGHT;
		if (callouts[i].elbowY < minY) {
			callouts[i].elbowY = minY;
		}
	}
}

function drawCallout(ctx: CanvasRenderingContext2D, c: Callout, textColor: string, fontFamily: string) {
	const endX = c.right ? c.elbowX + LINE_ACROSS : c.elbowX - LINE_ACROSS;

	ctx.strokeStyle = c.color;
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(c.startX, c.startY);
	ctx.lineTo(c.elbowX, c.elbowY);
	ctx.lineTo(endX, c.elbowY);
	ctx.stroke();

	const textX = c.right ? endX + TEXT_GAP : endX - TEXT_GAP;
	ctx.fillStyle = textColor;
	ctx.textAlign = c.right ? 'left' : 'right';

	ctx.font = `600 ${FONT_SIZE}px ${fontFamily}`;
	ctx.textBaseline = 'bottom';
	ctx.fillText(c.name, textX, c.elbowY - 1);

	ctx.font = `${FONT_SIZE}px ${fontFamily}`;
	ctx.textBaseline = 'top';
	ctx.fillText(c.detail, textX, c.elbowY + 1);
}

export function createPieCalloutPlugin(options: PieCalloutOptions): Plugin<'pie' | 'doughnut'> {
	const minPercent = options.minPercent ?? 0;

	return {
		id: 'pieCallout',
		afterDatasetsDraw(chart) {
			const values = (chart.data.datasets[0]?.data ?? []) as unknown[];
			const labels = (chart.data.labels ?? []) as unknown[];
			const arcs = chart.getDatasetMeta(0).data as unknown as ArcElement[];
			const callouts: Callout[] = [];

			arcs.forEach((arc, i) => {
				if (!chart.getDataVisibility(i)) return;
				const value = Number(values[i]) || 0;
				const percent = percentOfTotal(value, values);
				if (value <= 0 || percent < minPercent) return;

				const { x, y, startAngle, endAngle, outerRadius } = arc.getProps(
					['x', 'y', 'startAngle', 'endAngle', 'outerRadius'],
					true
				);
				const mid = (startAngle + endAngle) / 2;
				const cos = Math.cos(mid);
				const sin = Math.sin(mid);

				callouts.push({
					right: cos >= 0,
					startX: x + cos * outerRadius,
					startY: y + sin * outerRadius,
					elbowX: x + cos * (outerRadius + LINE_OUT),
					elbowY: y + sin * (outerRadius + LINE_OUT),
					color: String(arc.options.backgroundColor ?? options.textColor),
					name: String(labels[i] ?? ''),
					detail: `${options.formatValue(value)} (${Math.round(percent)}%)`
				});
			});

			spreadVertically(callouts.filter((c) => c.right));
			spreadVertically(callouts.filter((c) => !c.right));

			const ctx = chart.ctx;
			const fontFamily = String(Chart.defaults.font.family);
			ctx.save();
			callouts.forEach((c) => drawCallout(ctx, c, options.textColor, fontFamily));
			ctx.restore();
		}
	};
}
