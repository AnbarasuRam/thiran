# The design simulator

A 3D workbench in the Design tab (Design → Simulator) for building furniture board by board, in millimetres, the way a carpenter thinks about it. Then you load it and see what holds.

Code:
- [`sim-engine.js`](../sim-engine.js): pieces, drilling, cuts, joints, the stress test and the cut list. No screen code.
- [`sim-ui.js`](../sim-ui.js): the 3D view and the tools.

Tests: `node --test tests/*.test.js`.

## What you can do

- **Start from** a slanted writing desk, a small stool, a book shelf, a book stand, or nothing. Undo and redo go back 60 steps. The design is saved on the device.
- **Add pieces** from timber-shop sizes:
  - 2″×2″ battens
  - 1″×3″ and 1″×4″ rails
  - 5″ planks
  - 18 mm boards
  - 12 mm and 6 mm plywood

  The woods are teak, sal, rubberwood, mango, pine, plywood and MDF, each with its real density, strength and stiffness.
- **Shape each piece:**
  - length, width and thickness, in mm with steppers (and inches shown)
  - flat, on edge or upright
  - turned 90°
  - tilted either way, in degrees
  - its position, to 1 mm
- **Drill:** through the face, into the edge, or into either end, with bits from a 3 mm pilot to a 35 mm Forstner, through or to a depth.
- **Cut:** slots and notches from either face or edge, and angled ends (so a slope sits flat or a leg sits plumb).
- **Attach** one piece to a side of another (top, underneath, left, right, front, back). It lines up at the start, centre or end, with an offset, and follows a slope if the other piece is tilted. You can also join two touching pieces where they are. Fixings:
  - screws (pilot holes drilled for you)
  - nails
  - dowels (holes in both pieces)
  - bolts
  - glue
  - a housing joint: the other piece gets a slot exactly as wide as this one (the Maker Spec's fit rule)
  - mortise and tenon
- **Views:** drag to turn, pinch or scroll to zoom, two fingers to pan. Front, side and top views are true to scale.
- **Stress test:**
  - a load from 0 to 200 kg, spread over the top or all on one piece
  - a sideways push at the top
  - Pieces turn green, amber or red by how hard they work, and arrows show the load.
- **Cut list:** every piece with its size, wood, holes and cuts, plus the hardware. Share it on WhatsApp or copy it for a carpenter near you, or ask us for the build kit.
- **From the guide:** "Open in the 3D simulator" under the guide's drawing brings its design in.
  - Pieces it has two of become a left and a right frame.

## How the stress test works

Light enough to run on a phone with every change, but with real engineering behind each check. It is a teaching tool, not engineering sign-off; the child still builds and tests the real thing.

1. **Load path:**
   - Each piece passes its weight, plus its share of the load, to the pieces holding it, toward the floor.
   - Pieces fixed by joints and pieces just resting on others both carry weight; resting ones are flagged so they get fixed.
   - Pieces with no path to the floor fall.
2. **Bending:** each horizontal piece is a beam between its supports (or sticking out from one).
   - The bending stress (M / S) is checked against a quarter of the wood's bending strength.
   - Holes drilled through the middle of the span weaken it.
   - A board on its edge is far stiffer than one lying flat, as in real life.
3. **Sag:** deflection over 1/200 of the span is flagged.
4. **Legs:** crushing, and buckling (Euler), with a safety factor of 3.
5. **Joints:** the load through each joint against what its fixings hold:
   - about 70 kg per screw
   - 25 kg per nail
   - 90 kg per 8 mm dowel
   - 300 kg per bolt
   - glue by area
   - cut joints most
6. **Tipping:** for each group of pieces that hang together, the weight (with the load) must sit over its own feet.
   - It reports the sideways push at the top that would tip it.
   - It calls the design tippy if a push under a tenth of its weight would do it.
   - Two side frames that aren't joined across are caught here.
7. **Wobble (racking), left-right and front-back:** a frame needs a panel, a slanting brace, or cut joints at the legs.
   - Screws alone wobble.
8. **The most it can take:** every stress grows in line with the load, so the test reports the load at which the first piece or joint reaches its limit, and which one.

## Not yet

- **Curved pieces and round rods.**
- **True 3D cutting:** slots and holes are drawn on the faces; the pieces aren't actually carved.
- **Moving parts:** drawers and hinges, the Maker Spec's movable pieces.
