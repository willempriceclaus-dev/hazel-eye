# Realism audit, 22 December 2026

Branch `realism-audit`, started from `bbf77f8`. Everything was rendered on a software renderer, so **frame rate is not measured**.

## Coverage

| Pass | Checked |
| --- | --- |
| 1x frame, 12 x 6 tiles | 72 of 72 on the original; whole frame again after every change |
| 23 regions at 4, 15, 60, 250 and 1000x | 115 of 115 on the fixed version |
| Same 115 views on the original | rendered, but many above 4x were out of focus because the capture script did not wait for autofocus, so skin, lash and corner views there are not a fair "before" |
| Poses | 8 gaze directions, 5 lid positions, 2 pupil sizes, click light, 4 camera swings, irritated, 7 iris colours |
| Motion | **not done**: blink, eye movement and pupil reaction were checked as still poses, not frame by frame |
| Crying | **not done**: still being built in `beta/` |
| Second full scan with no new faults | **not done**: stopped when new pushes appeared on main |

## Faults

Severity 1 = gives it away at a glance at 1x. 2 = visible when you look closely. 3 = only at high zoom or to an expert.

| # | Where | What was wrong | What real looks like | Cause | Sev | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Under the upper lid | Dotted shadow | Smooth soft edge | Early-out read 6 random taps; now an even ring that cannot miss an edge | 1 | fixed |
| 2 | Under the upper lid | Square steps in the shadow | Smooth | Distance to neighbouring shadow cells had the wrong sign | 1 | fixed |
| 3 | Iris, 4 to 60x | Opaque separate strands with black gaps, like wool | Cloudy cords that wave together, a raised crooked ring (collarette), round pits beside it [1][2][3] | Strand height, colour and shadow contrast too high; no collarette | 1 | fixed at 1 to 15x, improved at 60x and up |
| 4 | Lash roots | Blunt black ends sitting on the skin | Thin, brownish where they enter the skin [4][5] | No taper, dark root, sleeve only drawn above 1.8x | 1 | fixed |
| 5 | Lashes | Up to about 130 um wide on screen at 1x | Finer in reference photos | Radius | 2 | fixed |
| 6 | Closed eye | Upper lashes still point up | They fan down and out [6] | Curl did not depend on the lid | 1 | fixed |
| 7 | Closed eye | Strip of wet pink edge between the lids | One thin dark line [6] | Wet edge stayed at 20% when shut | 1 | fixed |
| 8 | Inner corner | Dark hole at the tip, felt-like lump, hard line against the white | Wet, salmon pink, soft blend [4] | Occlusion, colours, sharp mask | 1 | fixed |
| 9 | White, both sides | Vertical bars and lines | Even curve | Two sheets lay in the same place; the lower one's bend shaded it | 1 | fixed |
| 10 | White | Felt texture, thin threads | Smooth, with winding vessels of many widths [2][4] | Weave contrast, vessel layout | 2 | fixed at 1 to 15x |
| 11 | Skin | Straight seams above and below both corners, hairline from the outer corner | None | Lid curves used to lay out the skin map ended with a vertical slope | 1 | fixed; a faint trace is left low on the nose side |
| 12 | Tear duct openings | Black hole with a white ring | Small pale dimple [4] | Colour and relief | 2 | fixed |
| 13 | Lower lid edge | Bubbles for oil glands | Openings at regular intervals along one line [7] | Placement and depth | 2 | bubbles gone; openings are now too faint to see at 15x |
| 14 | Outer white, half closed | Nearly black | Shaded but readable | Occlusion too strong | 2 | fixed |
| 15 | Camera swung far round | Face ended in black, smeared skin at the other side | More face | Mesh and map too narrow | 1 | fixed; swing now stops at 0.58 instead of 0.75 |
| 16 | Camera swung left | White glare beside the inner corner | Mirrors the lid and nose | Unlimited grazing reflection | 2 | fixed |
| 17 | Skin, 60x and up | Furrows filled with one flat brown, rough cell faces | Flat cells with thin edges | Relief shadow and noise too strong | 3 | improved |

Measured: iris colour is within about 11% of the original on the inner ring and 2% on the outer ring at 1x. The upper lid covers the top of the iris by about 1.1 mm (normal: 1 to 2 mm).

## Still looks fake

- Iris above 60x looks like modelling clay.
- Skin at 60x and up looks like a render, not a microscope photo.
- Red cells on the retina look like glossy plastic at 1000x.
- Pits in the iris are too alike in size and spacing.
- Lids at half height: upper lashes tangle near the lid line.
- Lower lashes sit in one even row; real ones are more scattered.
- The caruncle is a little too beige.
- The eye opening measures about 29 mm wide. One study averaged 25.6 +/- 2.0 mm. Left alone, because it changes the whole face.
- "Dark umber" is a light amber. It was before too, and colours were to be kept.

## Unverified

No real image was viewed for: skin cells, lash scales, iris fibres above about 10x, lid edge cells, blood vessels above about 5x, retina. These were judged from general knowledge.

## Extra work for the graphics card

- Shadow edges: 12 first taps instead of 6, 38 full taps instead of 26, only in soft edges.
- Lash sleeves are now drawn at 1x too on strong cards: about 89,000 more triangles.
- Loading: 42 iris pits instead of 30.

## Merging with the crying build

`beta/eye.js` at `2b3a004` and this branch's `eye.js` share `bbf77f8` as their base. A test merge gives 8 small conflicts, all neighbouring edits: `SHAFT`, `VS_LASH`, the tear duct and output lines of `FS_SKIN`, and `FS_LASH` among them. Keep both sides. Render `still.jpg`, `still-tall.jpg` and `preview.jpg` again afterwards.

## References looked at (nothing copied)

1. commons.wikimedia.org: Iris Macro, Eye close-up (11622304153).jpg
2. commons.wikimedia.org: Eye closeup greebrown.jpg
3. commons.wikimedia.org: Iris of the Human Eye.jpg
4. commons.wikimedia.org: Lacrimal punctum.jpg
5. commons.wikimedia.org: Close-up of human eyelashes.jpg
6. commons.wikimedia.org: Eye Eye (4222642572).jpg
7. PMC3072162 (text)

Sizes: PMC10371930, 10.1007/s10792-023-02669-3.
