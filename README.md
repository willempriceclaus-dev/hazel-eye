# Hazel macro eye

A photoreal hazel eye you can zoom into 1000 times, drawn live with WebGL 2. Everything is generated in the browser: no photos, no textures to download, no libraries.

Open `index.html` from any web server.

| Input | What it does |
| --- | --- |
| Move | The eye looks at the pointer |
| Scroll, pinch, or arrow up and down | Zooms into whatever is under the pointer, up to 1000x |
| Z | Dives in by itself at the pointer. Press again to stop, or at the bottom to come back out |
| X | Backs out by itself |
| Left-drag while zoomed in | Moves around |
| Click or hold | Brightens the window; the pupil tightens after about 0.2 s |
| Right-drag | Moves the camera around the eye |
| Double-click, or 1 to 7 | Blinks and returns with another iris |
| Hold C | Cries. A tap gives one tear; the longer you hold, the more tears there are. Let go and it stops, drains and dries |
| A, S, T, U, G, H | Feelings: affection, sadness, tiredness, suspicion, fear, hurt. Press the same key again to go back to normal. Sadness turns into crying if you wait |
| Hold D | Holds the lids open: the tear film breaks into dry patches and the eye reddens. Let go and one hard blink wets it again |
| Hold L and move | Moves the window. Press L twice quickly to put it back |
| B | Camera flash |
| K | Drops a loose lash on the eye. It drifts with every blink until tears carry it out |
| Drag on the skin around the eye | Rubs it. When zoomed in, hold R and drag |
| Rush the pointer at it | It flinches. Do it often and it gets used to you |
| W | Webcam reflection in the eye, on or off |
| N | Reacts to loud sounds such as a clap, on or off |
| E, or a three-finger tap | Opens the eye editor. Everything you set is saved in the address, so the link is the eye |
| Space, F, M | Blink, full screen, mute |
| + and - | Raise or lower the drawing resolution by hand; 0 goes back to automatic |
| P | Shows frame rate, graphics card and drawing size |

## What is in there

At 1x the picture is 46 mm wide; at 1000x it is 46 micrometres.

| Zoom into | You reach |
| --- | --- |
| Skin | furrow net, pores and downy hair, then overlapping horny cells about 27 um across, then a few bacteria under 1 um |
| Lashes | the round mouth of the follicle with its dark canal, then overlapping cuticle scales on a shaft 50 to 100 um thick |
| Lid edge | oil gland openings, then the small living cells of the wet margin |
| White of the eye | vessels, capillaries in single file, moving red cells 7.5 um wide, surface cells, goblet cells |
| Edge of the cornea | hairpin capillary loops and pale ridges |
| Iris | crypts, collarette, wavy outer strands, pigment cells, collagen fibrils |
| Pupil | the retina: optic disc 1.86 x 1.75 mm, arteries and veins that branch down to one joined capillary mesh, nerve fibres, nerve cells, pigment cells, then cones and rods. Every blood cell is a solid with the measured shape of a red cell, and it follows the flow through the mesh |
| Inner corner | the caruncle (about 3.5 x 2.8 mm) with its fine hairs, the fold beside it, and the two 0.3 mm tear duct openings 6 to 6.5 mm from the corner |

Sizes come from published measurements: retina from Webvision (NCBI NBK11556) and Curcio et al. 1990; lashes from L'Oreal Recherche 2009 and Na et al. 2006; eyelid skin cells from core.ac.uk 287582256; conjunctival cells from PubMed 19594558; conjunctival vessels from PMC3253734; lid glands from PMC11608626. The layout of every cell, fibre and vessel is made up, not copied from a person. It is a picture, not a medical reference.

## The crying

The water is a simulation, not an animation. It is one layer with real thickness over the eye, the lid and the cheek, on a grid with cells 45 micrometres wide, stepped 180 times a second. Surface tension (45 mN/m), gravity, the grip of dry and wet skin and the exact volume decide how it moves. What is chosen for it is how much the gland makes, and where and when the brim gives way.

A resting eye holds a little over half a microlitre in the line along the lid. Tears well up in the inner corner first and spread outward from there. The line thickens and bulges, and then it goes over a few microlitres at a time: separate tears, 2 to 3 mm wide, at uneven moments. Most start at or near the inner corner; with harder crying more places along the lid join in. Crying harder means more tears, not bigger ones. Each one waits under the lashes until its weight beats the grip of its edge, then runs, pauses and wanders down the cheek. Tears that touch become one. The picture behind the water is bent through its surface, and the window's light is gathered into a bright patch on the skin beyond it. When it stops, the last tears stay where they are for a few seconds, then slip away or dry.

A blink works on the water too. The closing lids squeeze the pool along the lid and over the edge, some of it into the corner and some into the lashes, and jolt the beads close by into smaller ones. What leaves the pool is taken out of it. The lid then draws a fresh film over the eye that ripples for a moment and settles.

When wet lids part after a blink, a thin sheet of water stays stretched between them, draws in at the waist and snaps. After a while fine threads of mucus drift in the pool, and the upper lashes, which touch the water at every blink, clump together.

At rest the simulation is switched off, and while you cry only the squares of the grid that hold water are worked on.

## Feelings, reflexes and touch

A feeling is made only from the height and slant of the lids, how often and how slowly it blinks, how wide the pupil is and where it looks. One blends into the next.

The camera flash lights the back of the eye through the pupil, which is why the pupil glows red for a moment. The lids shut after about 0.13 seconds and the pupil after about 0.2, so both come too late for the photo.

The webcam and the microphone are off until you press W or N, and the browser asks you first. The picture and the sound are used only on your computer. Nothing is stored or sent. With the webcam on, the eye also looks at whatever moves in front of the camera while the pointer rests.

## How it stays fast

Nothing can hold a whole eye at 1000x, so detail is drawn in stages. Whatever is on screen is redrawn into a sharp map the size of the view, from the same strokes and formulas at the new scale. While you move, a quarter-size sketch is used; the full drawing replaces it when you stop.

On a strong desktop graphics card the eye is drawn at up to twice the screen resolution in each direction and scaled down. Other machines get a lighter version. If frames start arriving late the drawing size drops, then climbs back. If the browser is not using the graphics card at all, the still stays up with a note saying so. Add `?fast` to the address for the lighter version or `?max` to force the full one. The first visit takes longer because the graphics driver has to prepare the shaders; later visits are quicker.

Sound starts on the first click. `still.jpg` shows while the page loads and stays up if WebGL 2 is not available. The stills and preview are renders of this page, not photographs.
