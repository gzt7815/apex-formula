# Circuit coordinates

## Width observations

The separate [width table](src/widths.js) is derived from the [Technical University of Munich racetrack database](https://github.com/TUMFTM/racetrack-database/tree/master/tracks), under [LGPL-3.0](src/width-license.txt). Track widths by TUMFTM, with satellite image processing by Andressa de Paula Suiti. Original centre lines © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The table retains only the sum of the two measured widths in millimetres at each station, without the TUM coordinates. The table records the source blob IDs. To substitute a new version, replace the corresponding numeric series and deploy from source using the repository workflow. The published site includes the unbundled table and license under src/.

## Plan geometry

[Tomislav Bacinger · F1 circuits](https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2/circuits) · cn-2004, it-1922, at-1969. The coordinate arrays in src/routes.js are from the GeoJSON LineStrings. The game reprojects, smooths and scales these coordinates. Track widths, heights, barriers, sectors and scenery are game approximations.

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
