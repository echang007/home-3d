# Our Home 3D

A walk-through 3D model of our flat for planning the renovation with the interior designer.
It runs in the browser on a laptop or a phone.

**Controls**
- Laptop: click the view to look around with the mouse (Esc frees the cursor). Walk with WASD or the arrow keys, hurry with Space, and press V to switch view.
- Phone: walk with your left thumb anywhere in the lower-left of the screen. Drag elsewhere to look around, and pinch to zoom.
- **Open things:** click or tap a cabinet door, drawer or fridge door, or aim at it and press E.
- **Part codes:** hold **Shift**, or press **Tags** on a phone, to show a code on every part, like `1F` or `2C`. The number is the room (1 Kitchen, 2 Dining, 3 Living, 4 Main bedroom, 5 Bedroom 2, 6 Bedroom 3, 7 Main bath, 9 Balcony). The letter is the part in that room. Use the codes to say exactly what to change. `homeTags()` in the browser console lists them all.
- **Walk** follows the person from behind, **Eyes** is first person, and **Plan** is a dollhouse view where you tap a floor to go there.
- **Go to** jumps to a room. **Finishes** swaps the kitchen floor, the dining and living floor, and the kitchen cabinet colour.

## What's modelled
- **Kitchen:** the ID render layout. A long run on the west wall holds the hob, the sink and the washer. The fridge stands by the dining doorway. The bathroom wall unit has an open light-oak niche with a floating shelf and LED lighting, plus a tall pantry.
- **Dining** (was the study): the table, four chairs, the cube shelf, the painting, the clock, the hatch to the kitchen and the wall fan.
- **Rest of the flat:** the walls, doors and windows are from the floor plan. The rooms are empty for now.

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
