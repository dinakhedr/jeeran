import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { currentMonth } from "@/lib/data";
import { yearOf } from "@/lib/ledger";
import { getYearRows } from "@/lib/report-data";

const cell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? "" : String(v);
  // Quote everything; a leading = + - @ could run as a formula in Excel.
  return `"${(/^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET(request: NextRequest) {
  await requireAdmin();
  const b = await currentBuilding();
  if (!b) return new Response("No building", { status: 404 });
  const y = Number(request.nextUrl.searchParams.get("y"));
  const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : yearOf(currentMonth());
  const rows = await getYearRows(b, year);
  const lines = [
    ["Date", "In/Out", "Flat", "Fund", "Category", "Description", "Method", "Amount (EGP)"].map(cell).join(","),
    ...rows.map((r) => [r.day, r.dir, r.flat, r.fund, r.category, r.description, r.method, r.dir === "out" ? -Number(r.amount) : Number(r.amount)].map(cell).join(",")),
  ];
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="jeeran-${year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
