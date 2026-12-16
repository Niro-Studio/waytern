import { formatCents, sumCents } from "@/lib/money";

const RAISED = new Set(["funded", "approved", "disbursed"]);

export type Progress = {
  raised: string;
  total: string;
  percent: number;
  available: number;
  totalSpots: number;
  fundedSpots: number;
};

export function campaignProgress(spots: { status: string; priceUsdc: string }[]): Progress {
  const total = sumCents(spots.map((spot) => spot.priceUsdc));
  const raised = sumCents(spots.filter((spot) => RAISED.has(spot.status)).map((spot) => spot.priceUsdc));
  const percent = total === 0n ? 0 : Number((raised * 10_000n) / total) / 100;
  return {
    raised: formatCents(raised),
    total: formatCents(total),
    percent,
    available: spots.filter((spot) => spot.status === "available").length,
    totalSpots: spots.length,
    fundedSpots: spots.filter((spot) => RAISED.has(spot.status)).length,
  };
}
