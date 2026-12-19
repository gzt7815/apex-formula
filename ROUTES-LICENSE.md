# Circuit coordinates

## Width observations

The separate [width table](src/widths.js) is derived from the [Technical University of Munich racetrack database](https://github.com/TUMFTM/racetrack-database/tree/master/tracks), under [LGPL-3.0](src/width-license.txt). Track widths by TUMFTM, with satellite image processing by Andressa de Paula Suiti. Original centre lines © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The table retains only the sum of the two measured widths in millimetres at each station, without the TUM coordinates. The table records the source blob IDs. To substitute a new version, replace the corresponding numeric series and deploy from source using the repository workflow. The published site includes the unbundled table and license under src/.

## Plan geometry

Monte Carlo's open arcade and graded tunnel lighting are informed by the
[2026 Monaco media kit](https://www.fia.com/sites/default/files/media_kit_2026_gb_03.06_1.pdf#page=21)
and [Formula 1's description of the harbour section](https://www.formula1.com/en/latest/article/90-years-on-why-monaco-still-retains-the-magic.OUHMG1RZHuF7lWv3m3Gpy).
The Nouvelle Chicane uses the original survey vertices with a shorter filter
at both apexes and the return to the quay. The T10–11 sequence and the
first and second intermediate timing references follow the [FIA diagram](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf#page=2).
Positions relative to a turn use the modelled apex, not a surveyed timing loop.
In the last sector the [F1 circuit guide](https://www.formula1.com/en/latest/article/explained-how-every-monaco-corner-got-its-name.5ClYqWmfpeUpsRJA6mDNaX)
counts the kink after the pool as T17, La Rascasse as T18 and Antony Noghès as T19.
The two [Swimming Pool changes of direction](https://www.formula1.com/en/latest/article/the-risk-perspective-how-f1-drivers-engineers-and-strategists-tackle-the-monaco-grand-prix.2GImf5MWJqGNRgUx7ZhNh8)
have independent smoothing lengths.
The 1.6 m paved margin inside the tunnel, rail tapers and arcade dimensions
are estimated for the game. City track verges inside the barriers are paved
except for the modelled kerbs. The white lines still define track limits.

Yas Marina's separate exit levels follow the [FIA circuit and pit lane map](https://www.fia.com/system/files/decision-document/2026_abu_dhabi_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) and [exit tunnel notes](https://www.fia.com/system/files/decision-document/2026_yas_marina_event_-_f2_yas_marina_competition_notes_2026_v2.pdf#page=7). Portal positions, clearance, lighting and slope are approximations.

The 24 Grands Prix and event lengths follow the [FIA announcement](https://www.fia.com/news/2027-fia-formula-one-world-championship-calendar-announced) and the individual circuits in the [Formula 1 2027 calendar](https://www.formula1.com/en/racing/2027). The complete ordered set of MIT source keys at commit `fda4a2f74728fa033c81ba8d3b628966a4a095d2` is

    bh-2002 sa-2021 au-1953 jp-1962 cn-2004 us-2022 ca-1978 mc-1929
    pt-2008 gb-1948 at-1969 be-1925 hu-1986 it-1922 es-2026 az-2016
    tr-2005 sg-2008 us-2012 mx-1962 br-1940 us-2023 qa-2004 ae-2009

Singapore runs in the reverse of the published coordinate order. Monaco, Qatar and Las Vegas have a shifted timing reference. The Madrid, Singapore, Austin and Lusail source polylines use a different nominal length from the 2027 pages. Control distances are scaled before smoothing. See the FIA circuit maps for [Madrid](https://www.fia.com/system/files/decision-document/2026_madrid_event_-_circuit_map_-_madrid_2026.pdf#page=2) and [Lusail](https://www.fia.com/system/files/decision-document/2026_qatar_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2).

The additional road heights are manually smoothed approximations informed by the terrain tiles. Turn stations, widths, banking, sector marks, grid offsets, pit speeds and buildings are game estimates. Pit approaches are parameterised relative to the racing line, guided where available by mapped raceway ways © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), including 187123422, 1121870473, 120917578, 1017340352, 413000959, 850261588, 157790380, 231417580, 1552567031, 1513267145, 295742111, 100484287, 514836373, 638504647, 1223479152, 1037707300 and 176695253–55. The derived layout data in [pit-lane.js](src/pit-lane.js) is also available under ODbL 1.0. The 12 service positions and lane widths are normalised for playability. These are visual reconstructions, not event engineering diagrams or survey-grade models.

[Tomislav Bacinger · F1 circuits](https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2/circuits) · cn-2004, it-1922, at-1969, gb-1948, be-1925, br-1940. The WGS84 arrays in [src/routes.js](src/routes.js) keep the pinned GeoJSON LineStrings in source order. The game reprojects, smooths and scales these coordinates. The ID dates identify the venues, not a historical layout variant.

| Course | Geometry file and blob | Reference for the GP layout |
| --- | --- | --- |
| Silverstone | gb-1948.geojson, `6cd447e0194047d5454fed346185c0fe37b7890a` | [FIA 2025 British GP circuit map V2](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_v2.pdf#page=2), 5.891 km and 18 turns. The game places zero on Hamilton Straight before Abbey, rather than the National Pits Straight in the source. |
| Spa-Francorchamps | be-1925.geojson, `f063a30add10634b6138126def498484237e53c3` | [FIA 2025 Belgian GP circuit map](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf#page=2), 7.004 km and 19 turns. The game uses the GP control line before La Source, rather than the lower pits by Eau Rouge. |
| Interlagos | br-1940.geojson, `8a4c39663393646f983b4987ec71fecf7b26b1b0` | [FIA 2025 São Paulo GP circuit map](https://www.fia.com/system/files/decision-document/2025_sao_paulo_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_and_red_zones_map.pdf#page=2), 4.309 km and 15 turns, anticlockwise through the Senna S. |

The FIA maps guide the corner numbering, timing references and locations of the straight sections. Their artwork is not part of the game. The GP control lines and sector stations are estimated from the maps; the game uses a single start/finish line. DRS areas follow the broad 2025 map locations, shortened where needed for gameplay. They are not event-accurate activation/detection maps or a reproduction of the 2026 rules.

Widths and crossfalls for Silverstone, Spa and Interlagos are original game estimates. The height profiles use the broad terrain and ranges described by [Formula 1's elevation overview](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc) and [Spa's corner guide](https://www.spa-francorchamps.be/en/news/96_the-corners-of-the-spa-francorchamps-circuit) as references. Cross-sections, elevation stations, barriers and scenery are gameplay approximations, not lidar or engineering surveys.

Copyright (c) 2019-2025 Tomislav Bacinger

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Harbour junction and Madrid gradients

The Monte Carlo and Madrid corrections use the survey sources above.
The [Madrid organiser's corner profiles](https://www.madring.com/circuito)
inform track widths, notably 12 m on the bank, and its 24% maximum crossfall.
The unbanked direction, elevation trend and order of features were checked
against [OpenF1](https://openf1.org/docs/) historical qualifying observations
(Monaco 2025, session 9975, driver 4, lap 26 and Madrid 2026,
session 11365, driver 1, lap 18) and the F1 onboard footage
[at the harbour](https://www.bilibili.com/video/BV1uEjMzcEyC/) and
[at IFEMA](https://www.bilibili.com/video/BV1T2YY6dECn/).
The line a driver took does not measure the road centre.
Kerbs, verge depths, trackside structures, deck extents, the vertical profile
and the spacing between barriers are estimates. The graphics are original.
The repository contains no race footage or raw telemetry.
