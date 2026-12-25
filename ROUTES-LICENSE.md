# Circuit coordinates

## Width observations

The separate [width table](src/circuits/data/widths.js) is derived from the [Technical University of Munich racetrack database](https://github.com/TUMFTM/racetrack-database/tree/master/tracks), under [LGPL-3.0](src/circuits/data/width-license.txt). Track widths by TUMFTM, with satellite image processing by Andressa de Paula Suiti. Original centre lines © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The table retains only the sum of the two measured widths in millimetres at each station, without the TUM coordinates. The table records the source blob IDs. To substitute a new version, replace the corresponding numeric series and deploy from source using the repository workflow. The published site includes the unbundled table and license under src/.

## Plan geometry

Monte Carlo's open arcade and graded tunnel lighting are informed by the
[2026 Monaco media kit](https://www.fia.com/sites/default/files/media_kit_2026_gb_03.06_1.pdf#page=21)
and [Formula 1's description of the harbour section](https://www.formula1.com/en/latest/article/90-years-on-why-monaco-still-retains-the-magic.OUHMG1RZHuF7lWv3m3Gpy).
The Nouvelle Chicane uses a local tangent alignment fitted to the harbour
survey and joined to the road towards Tabac. The [2026 Monaco race onboard](https://www.bilibili.com/video/BV15eEg6vEcB/?t=49)
at 00:49–00:57 shows the right-hand braking strip, upright distance
boards, open escape road and chevrons on exit. Rail setbacks, kerb
height, endpoints and neutral panels are visual estimates. The T10–11 sequence and the
first and second intermediate timing references follow the [FIA diagram](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf#page=2).
Positions relative to a turn use the modelled apex, not a surveyed timing loop.
In the last sector the [F1 circuit guide](https://www.formula1.com/en/latest/article/explained-how-every-monaco-corner-got-its-name.5ClYqWmfpeUpsRJA6mDNaX)
counts the kink after the pool as T17, La Rascasse as T18 and Antony Noghès as T19.
The two [Swimming Pool changes of direction](https://www.formula1.com/en/latest/article/the-risk-perspective-how-f1-drivers-engineers-and-strategists-tackle-the-monaco-grand-prix.2GImf5MWJqGNRgUx7ZhNh8)
have independent smoothing lengths.
The 1.6 m paved margin inside the tunnel, rail tapers and arcade dimensions
are estimated for the game. City track verges inside the barriers are paved
except for the modelled kerbs. The white lines still define track limits.

The [F1 Monaco circuit guide](https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-circuit-de-monaco.vFsmfGHr6RWyLFtxi58wi)
and [Mercedes corner guide](https://www.mercedesamgf1.com/news/f1-explained-how-each-of-the-iconic-monaco-gp-corners-got-its-name)
inform the sequence from Beau Rivage through Casino Square and the hotel
hairpin to the harbour. [Autosport's description of the approach](https://www.autosport.com/f1/news/the-best-ever-monaco-grand-prix-5080076/5080076/)
places the Casino on the driver's right and the Hôtel de Paris on the left.
The [left and right setbacks](src/circuits/verge.js)
are game estimates in metres from the white lines. The [building fronts,
balconies and planting](drive/track/monaco.js) are original approximations.
These changes leave the centre line, sector distances and lap length intact.

Yas Marina's separate exit levels follow the [FIA circuit and pit lane map](https://www.fia.com/system/files/decision-document/2026_abu_dhabi_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) and [exit tunnel notes](https://www.fia.com/system/files/decision-document/2026_yas_marina_event_-_f2_yas_marina_competition_notes_2026_v2.pdf#page=7). Portal positions, clearance, lighting and slope are approximations.

The 24 Grands Prix and event lengths follow the [FIA announcement](https://www.fia.com/news/2027-fia-formula-one-world-championship-calendar-announced) and the individual circuits in the [Formula 1 2027 calendar](https://www.formula1.com/en/racing/2027). The complete ordered set of MIT source keys at commit `fda4a2f74728fa033c81ba8d3b628966a4a095d2` is

    bh-2002 sa-2021 au-1953 jp-1962 cn-2004 us-2022 ca-1978 mc-1929
    pt-2008 gb-1948 at-1969 be-1925 hu-1986 it-1922 es-2026 az-2016
    tr-2005 sg-2008 us-2012 mx-1962 br-1940 us-2023 qa-2004 ae-2009

Singapore runs in the reverse of the published coordinate order. Monaco, Qatar and Las Vegas have a shifted timing reference. The Madrid, Singapore, Austin and Lusail source polylines use a different nominal length from the 2027 pages. Control distances are scaled before smoothing. See the FIA circuit maps for [Madrid](https://www.fia.com/system/files/decision-document/2026_madrid_event_-_circuit_map_-_madrid_2026.pdf#page=2) and [Lusail](https://www.fia.com/system/files/decision-document/2026_qatar_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2).

The additional road heights are manually smoothed approximations informed by the terrain tiles. Turn stations, widths, banking, sector marks, grid offsets, pit speeds and buildings are game estimates. Pit approaches are parameterised relative to the racing line, guided where available by mapped raceway ways © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), including 187123422, 1121870473, 120917578, 1017340352, 413000959, 850261588, 157790380, 231417580, 1552567031, 1513267145, 295742111, 100484287, 514836373, 638504647, 1223479152, 1037707300 and 176695253–55. The derived layout data in [pit-lane.js](src/circuits/pit-lane.js) is also available under ODbL 1.0. The 12 service positions and lane widths are normalised for playability. These are visual reconstructions, not event engineering diagrams or survey-grade models.

[Tomislav Bacinger · F1 circuits](https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2/circuits) · cn-2004, it-1922, at-1969, gb-1948, be-1925, br-1940. The WGS84 arrays in [src/circuits/data/routes.js](src/circuits/data/routes.js) keep the pinned GeoJSON LineStrings in source order. The game reprojects, smooths and scales these coordinates. The ID dates identify the venues, not a historical layout variant.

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

### Albert Park and Baku

The Albert Park T6 reconstruction uses the [Australian GP track guide](https://program.grandprix.com.au/issue-0-formula-1/track-guide/)
and the [direction of the widening](https://www.autosport.com/f1/news/f1-australian-gp-track-changes-albert-park/9517500/).
The right-side extension reaches 7.5 m. Its taper and the width of the
unchanged road are estimates. [Melbourne 2026 race](https://www.bilibili.com/video/BV16DPSzKE9U/?t=38)
shows the T6 spectator bank and, at 59 s, the gravel and covered stand
outside T10. [Baku 2024 race](https://www.bilibili.com/video/BV1Aj4de9ECf/?t=80)
shows the double white road marking before T15 and the right exit kerb.
The lakeside left/right at T9–10 and the
downhill left at Baku T15 use shorter smoothing lengths. The driving aid
also leaves more room at the kerb to preserve the two changes of direction.

### Onboard references

2026 年 12 月 19 日逐站校对。每站分别链接排位和正赛中的一个代表性片段，时间按播放器计，两段的起点不一定相同。马德里正赛采用集锦的首圈镜头，其余 23 站采用正赛车载，其中葡萄牙与土耳其是博塔斯的长录像。排位列均为实车车载。

同一站的场地和涂装会跨年变化。银石采用 2026 年正赛的红白路肩，可在 [Club 出口](https://www.bilibili.com/video/BV14eTX6LEmM/?t=96)看到绿底白齿。拉斯维加斯十五号弯内墙采用 2025 年雨地排位的深蓝色，2024 年干地正赛中的同一处为黄色。新加坡的白色钢拱用于对齐两年的桥位，墙面配色仅作辅助参考。

数据列按 [OpenF1 的标识](https://openf1.org/docs/)列出场次、车号、圈序。2021 年两站采用 TracingInsights 发布的车载记录。速度与位置采样沿测绘里程对齐，用于判断高差、转向和制动位置。不同年份、赛道版本、胎况以及 GPS 采样误差会影响结果。游戏没有导入实拍画面、原始遥测、转播图形或商业标识，也未声称达到激光扫描精度。

| 分站 | 排位车载 | 正赛 | 对照内容 | 参考数据 |
| --- | --- | --- | --- | --- |
| 巴林 | [2025 · 00:39](https://www.bilibili.com/video/BV1QFdzYrEr3/?t=39) | [2025 · 00:54](https://www.bilibili.com/video/BV1ZsdZYTEAu/?t=54) | 八号弯外蓝绿铺装、十号弯下坡及出弯紫色外沿 | [10010 / 81 / 14](https://api.openf1.org/v1/laps?session_key=10010&driver_number=81&lap_number=14) |
| 吉达 | [2025 · 01:16](https://www.bilibili.com/video/BV1JfLczdETg/?t=76) | [2025 · 01:22](https://www.bilibili.com/video/BV1pMLgzQEgt/?t=82) | 二十二号弯变向、蓝色铺装收窄，末段绿白路肩和灯列 | [10018 / 1 / 18](https://api.openf1.org/v1/laps?session_key=10018&driver_number=1&lap_number=18) |
| 墨尔本 | [2025 · 00:39](https://www.bilibili.com/video/BV17aQxYBE3x/?t=39) | [2026 · 00:56](https://www.bilibili.com/video/BV16DPSzKE9U/?t=56) | 湖畔公路分道线、九至十号弯出口的绿黄路肩和砂石 | [9689 / 4 / 19](https://api.openf1.org/v1/laps?session_key=9689&driver_number=4&lap_number=19) |
| 铃鹿 | [2025 · 00:36](https://www.bilibili.com/video/BV196RdYsE3Z/?t=36) | [2026 · 00:43](https://www.bilibili.com/video/BV1kpXhBpEV8/?t=43) | 德格纳第一个右弯外侧绿白带、砂石，跨线梁和桥后坡度 | [10002 / 1 / 16](https://api.openf1.org/v1/laps?session_key=10002&driver_number=1&lap_number=16) |
| 上海 | [2025 · 00:29](https://www.bilibili.com/video/BV1VsXWYbE5P/?t=29) | [2025 · 00:36](https://www.bilibili.com/video/BV1JmoWYEE4Z/?t=36) | 六号弯右内红绿岛面与左出口绿带，长直道末端的制动区 | [9994 / 81 / 19](https://api.openf1.org/v1/laps?session_key=9994&driver_number=81&lap_number=19) |
| 迈阿密 | [2025 · 00:50](https://www.bilibili.com/video/BV1ZyVczEE9j/?t=50) | [2026 · 01:03](https://www.bilibili.com/video/BV1zuRYBoEFU/?t=63) | 高架下坡顶、折返前的橙白路肩和下坡开口 | [10029 / 1 / 17](https://api.openf1.org/v1/laps?session_key=10029&driver_number=1&lap_number=17) |
| 蒙特利尔 | [2025 · 01:06](https://www.bilibili.com/video/BV1AeMsz1ETw/?t=66) | [2026 · 01:15](https://www.bilibili.com/video/BV1d6GR62Ei5/?t=75) | 最后一组减速弯、右侧分流线和蓝色冠军墙脚 | [9959 / 63 / 20](https://api.openf1.org/v1/laps?session_key=9959&driver_number=63&lap_number=20) |
| 摩纳哥 | [2025 · 00:41](https://www.bilibili.com/video/BV1uEjMzcEyC/?t=41) | [2026 · 00:50](https://www.bilibili.com/video/BV15eEg6vEcB/?t=50) | 隧道口右墙距离牌和制动路肩，左切、短直、右切与右侧逃生通道 | [9975 / 4 / 26](https://api.openf1.org/v1/laps?session_key=9975&driver_number=4&lap_number=26) |
| 波尔蒂芒 | [2021 · 00:41](https://www.bilibili.com/video/BV1US4y1k75G/?t=41) | [2021 · 41:42](https://www.bilibili.com/video/BV1hf4y1a7wp/?t=2502) | 下坡回头弯外侧绿带、八号弯后盲坡和反坡 | [2021 / 77 / 18](https://github.com/TracingInsights/2021/blob/main/Portuguese%20Grand%20Prix/Qualifying/BOT/18_tel.json) |
| 银石 | [2025 · 00:52](https://www.bilibili.com/video/BV1aNGFzAExL/?t=52) | [2026 · 00:58](https://www.bilibili.com/video/BV14eTX6LEmM/?t=58) | 旧发车直道、Copse 外侧绿蓝铺装和 Club 出口白齿 | [9943 / 1 / 17](https://api.openf1.org/v1/laps?session_key=9943&driver_number=1&lap_number=17) |
| 斯皮尔伯格 | [2025 · 00:54](https://www.bilibili.com/video/BV1NMgfzEEGW/?t=54) | [2026 · 01:07](https://www.bilibili.com/video/BV1NWKS6aEjd/?t=67) | 最后两个右弯出口的砂石带和红白红铺装 | [9951 / 4 / 17](https://api.openf1.org/v1/laps?session_key=9951&driver_number=4&lap_number=17) |
| 斯帕 | [2025 · 00:15](https://www.bilibili.com/video/BV1pM8vzfE1P/?t=15) | [2024 · 00:24](https://www.bilibili.com/video/BV1mH4y1c7Xr/?t=24) | 旧维修区护墙、谷底至 Raidillon 坡顶红黄路肩 | [9935 / 4 / 16](https://api.openf1.org/v1/laps?session_key=9935&driver_number=4&lap_number=16) |
| 亨格罗林 | [2025 · 00:44](https://www.bilibili.com/video/BV17chgzHEmg/?t=44) | [2024 · 00:45](https://www.bilibili.com/video/BV1ZZ421T73s/?t=45) | 六、七号弯的黄桥、浅色岛面和连续反打 | [9924 / 16 / 17](https://api.openf1.org/v1/laps?session_key=9924&driver_number=16&lap_number=17) |
| 蒙扎 | [2025 · 00:55](https://www.bilibili.com/video/BV1RrYTzVEHc/?t=55) | [2024 · 01:00](https://www.bilibili.com/video/BV1ZW421Q75h/?t=60) | 老赛道下穿段、桥墩和 Ascari 的红白绿内沿 | [9908 / 1 / 17](https://api.openf1.org/v1/laps?session_key=9908&driver_number=1&lap_number=17) |
| 马德里 | [2026 · 00:43](https://www.bilibili.com/video/BV1T2YY6dECn/?t=43) | [2026 集锦 · 00:47](https://www.bilibili.com/video/BV1k2YB6cEcb/?t=47) | 公路下穿、天桥后十一号弯红黄路肩与浅蓝细线、倾斜长弯的开口 | [11365 / 1 / 18](https://api.openf1.org/v1/laps?session_key=11365&driver_number=1&lap_number=18) |
| 巴库 | [2025 · 00:42](https://www.bilibili.com/video/BV1FRpdzYEUC/?t=42) | [2024 · 01:20](https://www.bilibili.com/video/BV1Aj4de9ECf/?t=80) | 老城路口、城墙和坡顶，十五号弯的双白线与下坡路肩 | [9594 / 16 / 19](https://api.openf1.org/v1/laps?session_key=9594&driver_number=16&lap_number=19) |
| 伊斯坦布尔 | [2021 · 00:41](https://www.bilibili.com/video/BV133411e7Hd/?t=41) | [2021 · 31:26](https://www.bilibili.com/video/BV1dT4y1d7qN/?t=1886) | 湿地黄桥、八号弯四次转向和弯后的下坡 | [2021 / 77 / 26](https://github.com/TracingInsights/2021/blob/main/Turkish%20Grand%20Prix/Qualifying/BOT/26_tel.json) |
| 新加坡 | [2025 · 00:51](https://www.bilibili.com/video/BV1AtxazyERu/?t=51) | [2026 · 00:54](https://www.bilibili.com/video/BV1cRp961E38/?t=54) | 安德逊桥白色桁架、沿街护墙和桥后回头弯 | [9892 / 63 / 17](https://api.openf1.org/v1/laps?session_key=9892&driver_number=63&lap_number=17) |
| 奥斯汀 | [2025 · 00:11](https://www.bilibili.com/video/BV1KqsFzsEjL/?t=11) | [2024 · 00:17](https://www.bilibili.com/video/BV1wkyVYZENa/?t=17) | 一号弯上坡、宽弯顶、右侧红色外带和下坡彩条 | [9884 / 1 / 11](https://api.openf1.org/v1/laps?session_key=9884&driver_number=1&lap_number=11) |
| 墨西哥城 | [2025 · 01:03](https://www.bilibili.com/video/BV1aZxwzkEBq/?t=63) | [2024 · 01:10](https://www.bilibili.com/video/BV1uJ1LYLEph/?t=70) | 体育场入口、两侧看台和绿岛外侧蓝紫色铺装 | [9873 / 4 / 20](https://api.openf1.org/v1/laps?session_key=9873&driver_number=4&lap_number=20) |
| 英特拉格斯 | [2025 · 00:08](https://www.bilibili.com/video/BV18LkUBREu8/?t=8) | [2024 · 00:14](https://www.bilibili.com/video/BV1X4DpYnEpt/?t=14) | 塞纳 S 弯下坡、雨地内缘和右侧看台 | [9865 / 4 / 20](https://api.openf1.org/v1/laps?session_key=9865&driver_number=4&lap_number=20) |
| 拉斯维加斯 | [2025 · 01:20](https://www.bilibili.com/video/BV1d8UsBUEfu/?t=80) | [2024 · 01:28](https://www.bilibili.com/video/BV1rUztYHEHK/?t=88) | 大道横道线、天桥、十四号弯右墙距离牌与十五号弯内墙 | [9640 / 63 / 24](https://api.openf1.org/v1/laps?session_key=9640&driver_number=63&lap_number=24) |
| 卢赛尔 | [2025 · 00:57](https://www.bilibili.com/video/BV1bqSPB7EL6/?t=57) | [2024 · 01:06](https://www.bilibili.com/video/BV1jT6TY9ESj/?t=66) | 连右弯的酒红白路肩、计时线前后的蓝紫红铺装 | [9846 / 81 / 17](https://api.openf1.org/v1/laps?session_key=9846&driver_number=81&lap_number=17) |
| 亚斯码头 | [2025 · 01:13](https://www.bilibili.com/video/BV1Df2RBWEh7/?t=73) | [2024 · 01:18](https://www.bilibili.com/video/BV1j6qNYrEAz/?t=78) | 酒店桥下、青色外沿和最后两个右弯 | [9835 / 1 / 17](https://api.openf1.org/v1/laps?session_key=9835&driver_number=1&lap_number=17) |
