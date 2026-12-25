import { NextResponse } from "next/server";

import { VERSOES_LEGAIS } from "@/lib/legal";

export function GET() {
  return NextResponse.json(VERSOES_LEGAIS);
}
