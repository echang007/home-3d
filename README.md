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

## Versions
- **V1** (the site root) is the current design and stays as it is.
- **V2** (`v2/`, https://echang007.github.io/home-3d/v2/) is the same layout with different materials and colours to compare. Its part codes match V1.
- The **V1 | V2** switch (top right) keeps where you stand and which way you look, so you can flip between them.
- V2 has its own copy of the code, models and Blender script, so editing it never touches V1. Its Finishes menu adds choices for:
  - cabinet fronts (incl. two-tone grey base / white top)
  - worktop
  - backsplash
  - niche and cabinet-interior laminate
  - plinth
  - kitchen wall paint
  - the kitchen-to-dining hatch: glass (clear / fluted / frosted), a laminate or aluminium frame, and a ledge in the worktop stone
- V2 also adds a hot & cold water dispenser beside the steamer. Its water line is hidden: it tees off the cold supply under the sink, runs behind the drawers and comes up through the worktop behind the unit. Its parts are named `x_*` so they get new codes (1BJ, 1BK) and every V1 code stays the same.
- V2's finishes and strip-light choice are saved separately from V1's.

## What's modelled
- **Kitchen** (25 mm above the dining room, with a small robot-vacuum ramp at the doorway):
  - **West wall run:**
    - 3-burner gas hob under a slim hood. The duct is boxed in inside the cabinets above.
    - Black undermount sink with a wide under-sink cupboard and its plumbing.
    - Sauce pull-out, chopping board and knife block.
    - Sintered-stone worktop, and a crystal tempered-glass backsplash with a wiring cover strip above it.
    - Wall cabinets, including a merged cabinet with two shelves and a flush cabinet over the sink.
    - LED strips under the cabinets: Warm, Natural or Cool.
  - **Bathroom wall:** open niche lined in grey laminate, with a floating shelf, a 3-socket power point and LED lighting. Steamer, air fryer, flask, kettle and water jug on the counter. Below: four pull-out drawers (cutlery tray in the left one) over two wide cupboards with no dividers (four doors, a long shelf in each), lined up with the four cabinets above.
  - **Window end:**
    - Three-panel window.
    - Washer, with a broom and dustpan in the gap beside it.
    - Two shelves above the washer holding detergent and a Monstera adansonii.
    - Wall recess with two white laundry baskets.
    - Clothes-pole holders outside.
  - **Fridge and floor:** glossy black top-freezer fridge with a magnetic towel rack, Roborock Qrevo S dock, and light switches on wall 1E.
  - **Ceiling:** rectangular LED panels.
  - **Finishes:**
    - Every door and drawer opens.
    - Cupboard interiors and inner door faces are the grey textured laminate from the sample photo.
- **Toilet** (off the kitchen recess, through a tri-fold door that folds inward to the right): built from the photos.
  - Grey marble tiles, dark-wood vanity, mirror cabinet, one-piece toilet, bidet spray and shower set.
  - Soil stack pipe, water heater, towel rack, roll holder, louvre window and pipe ledge.
- **Dining** (was the study):
  - Table, four chairs, cube shelf, painting and clock.
  - Wall fan in the corner and a rectangular LED panel.
  - An open hatch to the kitchen and a big picture window onto the balcony.
  - A 3-panel telescopic glass slider to the living room, stacking on the dining side.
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
