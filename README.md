# Hazel macro eye

A photoreal hazel eye in extreme close-up, drawn live with WebGL 2. Everything is generated in the browser: no photos, no textures to download, no libraries.

Open `index.html` from any web server.

| Input | What it does |
| --- | --- |
| Move | The eye looks at the pointer |
| Click or hold | Brightens the window; the pupil tightens after about 0.2 s |
| Scroll or pinch | Zooms into whatever is under the pointer, up to 15x |
| Right-drag | Moves the camera around the eye |
| Double-click, or 1 to 7 | Blinks and returns with another iris |
| Space, F, M | Blink, full screen, mute |
| + and - | Raise or lower the drawing resolution by hand; 0 goes back to automatic |
| P | Shows frame rate, graphics card and drawing size |

On a strong desktop graphics card the eye is drawn at up to twice the screen resolution in each direction and scaled down, with 8192-pixel skin and iris textures. Other machines get a lighter version. If frames start arriving late the drawing size drops, then climbs back. If the browser is not using the graphics card at all, the still stays up with a note saying so. Add `?fast` to the address for the lighter version or `?max` to force the full one.

Sound starts on the first click. `still.jpg` shows while the page loads and stays up if WebGL 2 is not available. The stills and preview are renders of this page, not photographs.
