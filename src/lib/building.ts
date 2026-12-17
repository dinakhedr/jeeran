import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getBuilding } from "./data";

export const BUILDING_COOKIE = "jeeran-building";

/** The building chosen in More, or the default one. Looked up once per request. */
export const currentBuilding = cache(async () => {
  const id = (await cookies()).get(BUILDING_COOKIE)?.value;
  return getBuilding(id);
});
