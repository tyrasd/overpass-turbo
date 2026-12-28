// nominatim module
import {OpenStreetMapProvider} from "leaflet-geosearch";

import configs from "./configs";

const provider = new OpenStreetMapProvider({
  params: {"X-Requested-With": configs.appname}
});

/** a place found by nominatim, `raw` is the original search result */
export type NominatimResult = Awaited<
  ReturnType<typeof provider.search>
>[number];

/** narrows down the results to those usable in the current context */
export type Filter = (result: NominatimResult) => unknown;

const cache: Record<string, Promise<NominatimResult[]>> = {};

/** returns all results for `search`, from the cache if it was queried before
 *
 * note: the nominatim usage policy forbids autocomplete style querying,
 * see https://operations.osmfoundation.org/policies/nominatim/
 */
export function get(search: string): Promise<NominatimResult[]> {
  // caching the promise also keeps concurrent searches down to one request
  cache[search] ??= provider.search({query: search}).catch((error) => {
    delete cache[search]; // a failed search should be retried, not remembered
    console.error("nominatim request failed", error);
    throw error;
  });
  return cache[search];
}

/** returns the first result for `search` that passes the optional `filter` */
export async function getBest(
  search: string,
  filter: Filter = () => true
): Promise<NominatimResult> {
  const result = (await get(search)).find(filter);
  if (!result) throw new Error("No result found");
  return result;
}
