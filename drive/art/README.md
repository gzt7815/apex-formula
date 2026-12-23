# Garage artwork

## eau-rouge.png

Original home background, 2026-12-23. Built-in image generation, composed
from the player's camera and lighting direction. This is an illustration,
independent of the selected race vehicle. The Pages build encodes AVIF
sizes and embeds a small fallback. Source photographs, previous studies
and screenshots are not distributed.

Final image prompt (the first reference was the distant S-bend study,
the second was the earlier close-up of the silver and blue car)

Edit the FIRST image, keep the breathtaking full climbing S-curve of the racetrack, high vantage, beautiful golden sunlight, sweeping red and yellow kerbs, forest, damp asphalt, sunset highlights, chalet, and depth. LANDSCAPE 16:9. The second image is only a reference for strong foreground speed blur, the livery and the grandstand. Make this feel like an intense 320 km/h motorsport panning photograph. Important changes:
1. REMOVE ALL FENCES, METAL RAILS, POSTS AND GUARDRAILS. No obstructions in front of the lens, absolutely no near wall on the right. The view opens wide on both sides; extend the track verge, grass and tarmac to the frame edges. Background should be dark green forest on the sides. Keep the climbing S shape itself, with its red and yellow painted kerbs, nearly unchanged, but leave some extra dark forest on right so distant cars near crest are at x=71% to 78% across the picture.
2. Restore a long, elegant, realistic grandstand crowded with hundreds of tiny spectators, with a sloping dark canopy and sunlit rim against the trees on the upper LEFT hillside behind the curve, between 15 and 48 percent across, as in the second reference. 
3. Push the nearest silver and cobalt blue Formula car MUCH closer to the lens. Rear three quarter view, 32% of the full image width (in between these two references), its center about 41% across, 76% down; whole car in frame. Bright white italic "GZone" across blue rear wing and "27" on endplate. VERY IMPORTANT: pronounced long exposure directional MOTION BLUR on the near car's rear wheels, rear wing trailing edge, and near tarmac and kerbs radiating out toward bottom left. A short hot red taillight streak and an intense spray of fine glowing golden sparks trailing low diagonally towards lower left behind it. The near car and asphalt should have photographic speed blur as in the second reference, while the track ahead is in crystal clear deep focus. Make the small red formula car in the middle of the bend noticeably smaller, ONLY 3 percent of the picture width, hugging the racing line. Two even smaller cars climbing at top right.
Film-grade warm shafts of light shining through the trees skimming the cars and racetrack, cool inky shadows. Emphasize speed, depth and scale without losing the naturalism. Entire frame a single photorealistic racing photograph, no extra text, no ads, no HUD, no watermark, no collage.

## Opening and optional covers

The four-second opening film is the supplied GZone Track Arena V5 master.
The build publishes the MP4 once, with its original audio. The matching
vector artwork in `model/parts/wordmark.js` follows the title at 2.6 seconds.
The G is used at badge size, GZone on narrow surfaces and GZone Track on
the start gantry, garage and loading screens.

The overview, cockpit detail and rear study come directly from the
GZone 27 model. The Pages build uses the same surfaces, loaded suspension,
rims, tyres, lamp rig and glacier silver and blue finish as the interactive workshop.
`tools/pavilion-stage.js` builds the backdrop, reflection and cameras.
The interactive garage, full-screen studio and race never depend on the
cover images for their geometry.

## events.jpg

Original mode illustrations generated on 2026-12-19. These represent the
three disciplines independently of the selected chassis or circuit.

Use case: photorealistic-natural. ONE SQUARE 1:1 image, designed as an exact THREE-ROW borderless contact sheet. Generate THREE DIFFERENT original wide panoramic photographs stacked vertically, one per row. Each row should be exactly one third of the square image height by the full image width, a 3:1 landscape panorama. Absolutely NO gutters, margins, borders, dividers or text. All three images use the SAME luxurious, restrained, warm grey colour grade of a European motor racing photographic monograph, consistent with the one-off Formula car in the given reference photograph. Beautifully tactile and realistic. Each row should be a finished photograph complete in the band. The subject within each photograph should be centred about 73% across the band, horizontally on its right side. Leave the LEFT third especially DARK in each photograph, to be overlaid later.
TOP ROW (from y=0 to 33.33%): An atmospheric, wide sunlit empty racing circuit at the edge of Italian pine woods, a receding left bend in the tarmac with a weathered understated white and red painted kerb, long morning shadows crossing the road and tall trees in early morning light. No cars. Quiet beautiful mist in the distance.
MIDDLE ROW (y=33.33% to 66.66%): A beautiful tightly cropped side view, portrait of a racing driver in a sophisticated understated matte champagne silver and black helmet with dark reflective smoked visor looking to the RIGHT, strapped into the graphite F1 car shown in the reference, seen through its curving carbon halo just before going on track. The silver helmet at x=72% is the hero subject of this band. No skin visible. In a shadowy pit lane, a delicate highlight across the visor, tangible photographic grain and natural depth of field. No lettering.
BOTTOM ROW (y=66.66% to 100%): Dramatic but stately photographic shot of a real race getting under way. A group of several contemporary open-wheel single-seater racing cars on a warm, sunny, dry grand prix circuit at golden hour, view from a telephoto lens TRACKSIDE behind the cars. Big rear tires in the foreground at centre right, the leading cars recede into the distance, packed grandstands behind. Natural rich muted dark green, burgundy and silver livery accents. Beautiful natural sunlight and soft heat haze.
Layout is crucial. EXACTLY three equal-height widescreen photographs, edge to edge, top to bottom. No text anywhere. No visible brands or logos, no graphics or badges, no frames, no artificial flares, no streaks or glow, no motion effects, no rain, no wet road, no saturated oranges or bright blues, no race game poster look.
