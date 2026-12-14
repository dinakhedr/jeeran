import "server-only";
import { cookies } from "next/headers";
import { getBuilding } from "./data";

export const BUILDING_COOKIE = "jeeran-building";

/** The building chosen in More, or the default one. */
export async function currentBuilding() {
  const id = (await cookies()).get(BUILDING_COOKIE)?.value;
  return getBuilding(id);
}
