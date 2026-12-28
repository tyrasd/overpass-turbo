// osmnames module
import {JsonProvider} from "leaflet-geosearch";

import configs from "./configs";

/** a single search result of the osmnames API */
interface OsmNamesResult {
  display_name: string;
  lat: number;
  lon: number;
  /** west, south, east and north boundary, in decimal degrees */
  boundingbox?: [number, number, number, number];
}

interface OsmNamesResponse {
  results: OsmNamesResult[];
}

/** searches osmnames, which may be queried for autocompletion (in contrast to
 * nominatim), see http://osmnames.org/api/
 */
export default class OsmNamesProvider extends JsonProvider<
  OsmNamesResponse,
  OsmNamesResult
> {
  constructor() {
    super({params: {key: configs.osmnamesApiKey}});
  }

  endpoint({query}: {query: unknown}): string {
    return this.getUrl(
      `https://search.osmnames.org/q/${encodeURIComponent(String(query))}.js`
    );
  }

  parse({data}: {data: OsmNamesResponse}) {
    return data.results.map((raw) => {
      const [west, south, east, north] = raw.boundingbox ?? [];
      return {
        x: Number(raw.lon),
        y: Number(raw.lat),
        label: raw.display_name,
        bounds: raw.boundingbox
          ? ([
              [south, west],
              [north, east]
            ] as [[number, number], [number, number]])
          : null,
        raw
      };
    });
  }
}
