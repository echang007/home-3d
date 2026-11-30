# Our Home 3D

A walk-through 3D model of our flat for planning the renovation with the interior designer.
It runs in the browser on a laptop or a phone.

**Controls**
- Laptop: click the view to look around with the mouse (Esc frees the cursor). Walk with WASD or the arrow keys, hurry with Space, use the mouse wheel to zoom, hold C to crouch, press V to switch view, and press F for full screen.
- Phone: walk with your left thumb anywhere in the lower-left of the screen. Drag elsewhere to look around, and pinch with two fingers to zoom.
- **Open things:** click or tap a cabinet door, drawer or fridge door, or aim at it and press E.
- **Part codes:** hold **Shift**, or press **Tags** on a phone, to show a code on every part, like `1F` or `2C`. The number is the room (1 Kitchen, 2 Dining, 3 Living, 4 Main bedroom, 5 Bedroom 2, 6 Bedroom 3, 7 Main bath, 9 Balcony). The letter is the part in that room. Use the codes to say exactly what to change. `homeTags()` in the browser console lists them all.
- **Walk** is first person (you're an invisible ghost). **Plan** is a dollhouse view with an orange marker for you; tap a floor to go there.
- **Strip light** cycles the under-cabinet LED strips between Warm, Natural and Cool.
- **Go to** jumps to a room. **Finishes** swaps the kitchen floor, the dining and living floor, and the kitchen cabinet colour.

## What's modelled
- **Kitchen** (25 mm above the dining room, with a sloped threshold):
  - West wall run: 3-burner gas hob, sink with plumbing in the cabinet below, and a two-level sauce pull-out.
  - Over the sink, a drying-rack cabinet with an open bottom. Two open shelves sit above the washer.
  - Worktops: sintered stone. Backsplash: crystal tempered glass.
  - Bathroom wall: an open dark-grey niche running the full width, with drawers and a cupboard below and cabinets above.
  - LED strips under the cabinets light the worktops.
  - Single-door fridge in near-black dark red.
  - Bucket recess under the window, and light switches on wall 1E.
  - Every door and drawer opens.
- **Toilet** (off the kitchen recess, through a tri-fold door that folds inward to the right): built from the photos.
  - Grey marble tiles, dark-wood vanity, mirror cabinet, one-piece toilet, bidet spray and shower set.
  - Soil stack pipe, water heater, towel rack, roll holder, louvre window and pipe ledge.
- **Dining** (was the study): the table, four chairs, the cube shelf, the painting, the clock, the open hatch to the kitchen and the wall fan.
- **Rest of the flat:** walls, doors (standing open), windows, skirting and cornice from the floor plan. The rooms are empty for now.

## Measurements
All sizes in `js/plan.js` were read off the floor plan and are about ±50 mm. Check these on site:
- kitchen width (~3.38 m)
- kitchen length (~5.0 m)
- dining (~3.38 × 3.18 m)
- ceiling height (2.6 m)

Change the numbers in `js/plan.js` and the whole model follows.

## Changing the furniture
The kitchen and dining furniture is built by `blender/build_furniture.py`. In Blender's Python console:

```python
ns = {}; exec(open(r"<repo>/blender/build_furniture.py").read(), ns); ns["run"]()
```

It builds into a separate `Home3D` scene and writes `models/kitchen.glb` and `models/dining.glb`.
Objects named `obs_*` block walking, and `ceil_light_*` become ceiling lights.

Uses [three.js](https://threejs.org) (MIT), vendored in `vendor/`.
