# Built areas, water and vegetation

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Used under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
The entire derived geographic database is available under that same ODbL 1.0 license, in [src/circuits/data/place-data.js](src/circuits/data/place-data.js), including way identifiers. It can also be downloaded [from the public site](https://gzt7815.github.io/gzone-track/src/circuits/data/place-data.js). No online map access is needed during a race.

Extracted from [OpenStreetMap via Overpass](https://overpass-api.de/) on 2026-12-14 UTC. Each bounding box is listed south, west, north, east in WGS84 degrees. Ways that touch a box can extend beyond its edges.

| Dataset key | Locality | Base time (UTC) | Bounds |
| --- | --- | --- | --- |
| cn-2004 | Shanghai | 14:44:59 | 31.334086, 121.212559, 31.347224, 121.230256 |
| it-1922 | Monza | 14:39:50 | 45.610118, 9.278297, 45.633104, 9.299256 |
| at-1969 | Spielberg | 14:43:59 | 47.217544, 14.751669, 47.228128, 14.773048 |
| gb-1948 | Silverstone | 14:38:50 | 52.061773, -1.026686, 52.080676, -1.006864 |
| be-1925 | Spa-Francorchamps | 14:26:35 | 50.425938, 5.957202, 50.447957, 5.979960 |
| br-1940 | Interlagos | 14:28:39 | -23.708144, -46.702936, -23.695238, -46.691633 |

The following 18 extracts use a 45 m² minimum area for closed polygons and keep up to 360 nearby features per circuit. Data was retrieved on 2026-12-15 via Overpass (overpass-api.de and overpass.private.coffee) and the OpenStreetMap map API where noted. Pit alignment notes in ROUTES-LICENSE.md are approximate.

| Dataset key | OSM base time | Bounds |
| --- | --- | --- |
| bh-2002 | 2026-12-15T04:36:48Z | 26.023885, 50.507829, 26.039086, 50.520836 |
| sa-2021 | 2026-12-15T04:38:45Z | 21.623158, 39.09849, 21.652317, 39.10892 |
| au-1953 | 2026-12-15T04:38:45Z | -37.856127, 144.959351, -37.835804, 144.981377 |
| jp-1962 | 2026-12-15T04:40:51Z | 34.836755, 136.519246, 34.850575, 136.546104 |
| us-2022 | 2026-12-15T04:40:51Z | 25.95302, -80.247231, 25.962791, -80.227316 |
| ca-1978 | 2026-12-15T04:41:49Z | 45.494859, -73.53308, 45.516499, -73.518809 |
| mc-1929 | 2026-12-15T04:43:54Z | 43.730161, 7.41817, 43.743315, 7.433409 |
| pt-2008 | 2026-12-15T04:42:52Z | 37.223873, -8.634813, 37.238683, -8.621613 |
| hu-1986 | 2026-12-15T04:46:56Z | 47.57537, 19.239063, 47.590675, 19.259872 |
| es-2026 | 2026-12-15T04:49:57Z | 40.462077, -3.628233, 40.482842, -3.609095 |
| az-2016 | 2026-12-15T04:49:57Z | 40.36034, 49.828038, 40.378349, 49.858078 |
| tr-2005 | 2026-12-15T04:51:04Z | 40.949204, 29.397109, 40.965145, 29.420333 |
| sg-2008 | 2026-12-15T04:49:57Z | 1.284365, 103.849362, 1.2971, 103.866626 |
| us-2012 | 2026-07-28T02:16:18Z | 30.12783, -97.646008, 30.141654, -97.621913 |
| mx-1962 | 2026-12-15 (OSM API) | 19.394843, -99.099183, 19.408611, -99.080762 |
| us-2023 | 2026-12-15 (OSM API) | 36.105727, -115.175905, 36.127741, -115.157383 |
| qa-2004 | 2026-12-15 (OSM API) | 25.481634, 51.445056, 25.499316, 51.462394 |
| ae-2009 | 2026-12-15 (OSM API) | 24.460957, 54.59915, 24.480849, 54.611974 |

## Coastlines, lakes and harbours

The additional [waterfront data](src/circuits/data/waterfront-data.js) is also © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. A [deployed copy](https://gzt7815.github.io/gzone-track/src/circuits/data/waterfront-data.js) accompanies the game. The extracts were retrieved 2026-12-15 via Overpass and the OSM map API. The Melbourne extract has a base timestamp of 2026-05-31. Source IDs include the following.

| Circuit | Boundary sources |
| --- | --- |
| Monaco | Coastline ways 166624054, 166624056, 1424754015 and adjoining ways, Port Hercule piers |
| Yas Marina | Coastline ways 24293927, 168410972, 188205155, 188215353, 188215354, 226044426 and 312181485, including pontoons from 188466584 |
| Jeddah | Coastline ways 40600375, 434970468 and relation 17098729 |
| Singapore | Marina Reservoir 9542146 and Singapore River 9569901 |
| Montréal | 1607596, 2223658, 15956768 and Olympic Basin 129924946 |
| Melbourne | Albert Park Lake 346429 |
| Baku | Caspian coastline ways 287035247 and 1528410534 |

The derived polygons join shoreline ways, close against a local window and leave room for the track and pit infrastructure. Each basin or deck stores an outer ring, then any inner rings. Each ring encodes an absolute WGS84 microdegree pair followed by deltas. Boat placements are generated from the available mooring space, stored as absolute microdegrees, orientation from east in 0.0001 radians, and length in decimetres. Boats and water levels are illustrative.

## Landmark positions and footprints

The [landmark table](src/circuits/venue-sites.js) and its [deployed copy](https://gzt7815.github.io/gzone-track/src/circuits/venue-sites.js) contain further geographic data derived from OpenStreetMap and available on the same ODbL 1.0 terms. Retrieved on 2026-12-15 from the map API and Overpass. The site IDs are way IDs except Austin (node 7911006730). The hotel wings follow 1228229328 and 520940413. The stadium grandstands in Mexico City follow 377679562 and 1315400018. Orientations, clearances and dimensions have been rounded or adapted for the game.

Geometry is original artwork. Reference information includes the [Suzuka wheel](https://sp.suzukacircuit.jp/park/attraction/circuit-wheel/), [Singapore Flyer](https://www.singaporeflyer.com/en/fun-facts), [Austin observation tower](https://circuitoftheamericas.com/blog/2024/2/20/all-about-the-cota-tower/), [Hard Rock Stadium canopy](https://www.hok.com/projects/view/miami-dolphins-hard-rock-stadium/) and [Yas Hotel grid shell](https://www.sbp.de/en/project/yas-hotel/).

## Reusing the database

The rows contain the OSM way ID, one class letter, a numeric attribute, an absolute longitude and latitude followed by successive longitude and latitude **deltas**. Coordinates are signed integers in millionths of one degree. Rings close implicitly.

- `b` buildings, `i` industrial or utility buildings, `h` residential buildings, `g` grandstands. A positive attribute is the tagged height in decimetres. A negative attribute is minus ten times the tagged level count. Zero means neither measurement is supplied.
- `f` wood or forest polygons, `w` water polygons, `t` rows of trees and `s` open streams or rivers. The two last classes are polylines. Stream widths in decimetres fall back to 90 for rivers and 19 for streams without a usable tag.

The selection retains simple closed ways for land cover and buildings. It omits relation assembly, tunnels, small outbuildings, addresses, names, and other unrelated tags. Small polygons under 42 m² were removed, with a 125 m² cutoff for general buildings around Interlagos. Coordinates are rounded and outlines simplified at tolerances of roughly 0.45 to 2 m.

## Rendering limits

The original buildings' appearance, window arrangement, untagged heights, tree distribution, water levels, trackside signs and spectator facilities are artistic approximations. Features inside the safety margin around the playable road, runoffs, pit lane and purpose-built landmarks may be omitted. The source can include changes after a given race. The published database keeps the original geographic reference, separate from the simulator's projected coordinates and procedural artwork.

## Starting straights, grandstands and quay apartments

The station ranges in [start-straight.js](src/circuits/start-straight.js) use the above
OSM data, registered to the local timing line of each of the 24 venues.
This additional tabulation is available under the same ODbL 1.0 terms.
Some estimates use the centre of a roof or canopy instead of a wall.
Temporary stands change each year. The service apron, storey heights, seating,
roof details, materials and colours are interpretations for this game. They
are not laser surveys or homologation dimensions. An open service extension
keeps all twelve game stalls usable where the occupied ranges differ.

Additional architectural references include
[Montréal's paddock](https://www.parcjeandrapeau.com/en/development-projects-work/espace-paddock-circuit-gilles-villeneuve-montreal/),
[Istanbul's roof](https://www.tesem.com.tr/project/istanbul-park-main-grandstand-roof/),
[Lusail](https://tilke.de/projects/lusail-race-track-qatar/),
[Grand Prix Plaza](https://www.grandprixplaza.com/about-us/),
[Miami](https://f1miamigp.com/tickets/grandstand/start-finish/),
[Austin](https://circuitoftheamericas.com/ticket/grandstands-and-reserved-seating-f1/)
and [Madrid](https://www.madring.com/circuito).
No broadcast footage, logos or photography from these sources is distributed.

## Nouvelle Chicane and Port Hercule

The local tangent frame, carriageway and shore use OpenStreetMap ways
[1081401613](https://www.openstreetmap.org/way/1081401613),
[166624056](https://www.openstreetmap.org/way/166624056) and
[1094630555](https://www.openstreetmap.org/way/1094630555) together with
the Monaco route listed in ROUTES-LICENSE.md. The waterfront and local
coordinates in src/circuits/quay.js are available under the ODbL above. Additional
moored yachts illustrate race-weekend density. Their positions and sizes
are estimated. No individual boat, building facade or barrier is surveyed.

The harbour sight lines, the centre marking and the right-hand opening are
based on the [2025 onboard at 00:41–00:50](https://www.bilibili.com/video/BV1uEjMzcEyC/)
and [FIA race director notes](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_.pdf#page=6).
The game checks white-line limits. It does not simulate a marshal authorising
re-entry. The lane has a physical impact barrier at its far end.

## Marina Bay, Austin and Mexico City

The truss placement uses [Anderson Bridge](https://www.openstreetmap.org/way/29377119)
and its [adjacent](https://www.openstreetmap.org/way/395859738)
[paths](https://www.openstreetmap.org/way/448084959). The separate East Coast
Parkway decks use crossings mapped by OpenStreetMap contributors. The
bridge length is based on the [published dimensions](https://en.wikipedia.org/wiki/Anderson_Bridge_(Singapore)).
The scenery in Austin uses the [park footprint](https://www.openstreetmap.org/way/1528624091)
and [lift](https://www.openstreetmap.org/way/1528624097). The base of the
[stadium](https://www.openstreetmap.org/way/1315412542) remains open for the
race-weekend track. Derived locations follow the ODbL terms above.
The vertical profiles of structures and individual supports, spectator
placement and temporary suites are visual estimates.

## Portimão, Las Vegas and Abu Dhabi

The [Torre VIP footprint](https://www.openstreetmap.org/way/157736297)
anchors the Portuguese tower. Four banks at Yas Marina use paired profiles
from the [North](https://www.openstreetmap.org/way/168411369),
[West](https://www.openstreetmap.org/way/133907352),
[Marina](https://www.openstreetmap.org/way/133907079) and
[South](https://www.openstreetmap.org/way/133907081) stands.
The approach and exit of the Las Vegas Strip include crossing positions
and skews derived from OpenStreetMap ways 1436531125, 155133670, 146617830,
25724074, 25724071, 133878942, 297110936, 43875943 and 395310512. Crosswalks
were located from a race-area OSM map extract on 19 December 2026.
The derived geographic values in [venue-sites](src/circuits/venue-sites.js),
[calendar](src/circuits/calendar.js) and [scenery](drive/track/scenery.js) are available
under the ODbL terms above. Heights, overhangs, arches and access stairs
are estimated. Temporary changes for each event can differ from this map.
