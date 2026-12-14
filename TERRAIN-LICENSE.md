# Elevation data

Data obtained 2026-12-14 from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
The source is [Mapzen / Tilezen Skadi](https://github.com/tilezen/joerd/blob/master/docs/formats.md#skadi), WGS84, one arcsecond. See the [providers and attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

- Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich.
- Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers.
- United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved.
- United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
- Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration.

## Adaptations

The game includes cropped, packed elevations in `src/earth-heights.js`. Use e.g. [N50E005](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N50/N50E005.hgt.gz) as the template for the original 3601 × 3601 signed big-endian grids. The 512 azimuth samples in `src/earth-ridges.js` record the maximum terrain slope along a ray from the centre of the track bounding box. Each ray samples three annuli at 37 m intervals over 825–1,720 m, 1,550–3,200 m and 3,000–6,400 m. The reference elevation is the median of a 900 m square sampled every 50 m, plus 3 m.

| Venue | Skadi tiles |
| --- | --- |
| Shanghai | N31E121 |
| Monza | N45E009 |
| Spielberg | N47E014 |
| Spa-Francorchamps | N50E005, N50E006 |
| Silverstone | N52W002, N52W001 |
| Interlagos | S24W047 |

These elevations are suitable for the visual landscape. The road surface, crossfall, kerbs, circuit furniture and structures are not measured by this grid. The in-game course has its own smoothed length calibration. The terrain transitions from the engineered verge to the height field from 47 to 152 m away. Source vertical offsets and panorama positions are approximate.
