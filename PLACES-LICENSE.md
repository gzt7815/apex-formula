# Built areas, water and vegetation

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Used under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
The entire derived geographic database is available under that same ODbL 1.0 license, in [src/place-data.js](src/place-data.js), including way identifiers. It can also be downloaded [from the public site](https://gzt7815.github.io/apex-formula/src/place-data.js). No online map access is needed during a race.

Extracted from [OpenStreetMap via Overpass](https://overpass-api.de/) on 2026-12-14 UTC. Each bounding box is listed south, west, north, east in WGS84 degrees. Ways that touch a box can extend beyond its edges.

| Dataset key | Locality | Base time (UTC) | Bounds |
| --- | --- | --- | --- |
| cn-2004 | Shanghai | 14:44:59 | 31.334086, 121.212559, 31.347224, 121.230256 |
| it-1922 | Monza | 14:39:50 | 45.610118, 9.278297, 45.633104, 9.299256 |
| at-1969 | Spielberg | 14:43:59 | 47.217544, 14.751669, 47.228128, 14.773048 |
| gb-1948 | Silverstone | 14:38:50 | 52.061773, -1.026686, 52.080676, -1.006864 |
| be-1925 | Spa-Francorchamps | 14:26:35 | 50.425938, 5.957202, 50.447957, 5.979960 |
| br-1940 | Interlagos | 14:28:39 | -23.708144, -46.702936, -23.695238, -46.691633 |

## Reusing the database

The rows contain the OSM way ID, one class letter, a numeric attribute, an absolute longitude and latitude followed by successive longitude and latitude **deltas**. Coordinates are signed integers in millionths of one degree. Rings close implicitly.

- `b` buildings, `i` industrial or utility buildings, `h` residential buildings, `g` grandstands. A positive attribute is the tagged height in decimetres. A negative attribute is minus ten times the tagged level count. Zero means neither measurement is supplied.
- `f` wood or forest polygons, `w` water polygons, `t` rows of trees and `s` open streams or rivers. The two last classes are polylines. Stream widths in decimetres fall back to 90 for rivers and 19 for streams without a usable tag.

The selection retains simple closed ways for land cover and buildings. It omits relation assembly, tunnels, small outbuildings, addresses, names, and other unrelated tags. Small polygons under 42 m² were removed, with a 125 m² cutoff for general buildings around Interlagos. Coordinates are rounded and outlines simplified at tolerances of roughly 0.45 to 2 m.

## Rendering limits

The original buildings' appearance, window arrangement, untagged heights, tree distribution, water levels, trackside signs and spectator facilities are artistic approximations. Features inside the safety margin around the playable road, runoffs, pit lane and purpose-built landmarks may be omitted. The source can include changes after a given race. The published database keeps the original geographic reference, separate from the simulator's projected coordinates and procedural artwork.
