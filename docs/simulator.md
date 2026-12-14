# The design simulator

A 3D workbench in the Design tab (Design → Simulator) for building furniture board by board, in millimetres, the way a carpenter thinks about it. Then you load it and see what holds.

Code:
- [`sim-engine.js`](../sim-engine.js): pieces, drilling, cuts, joints, the stress test and the cut list. No screen code.
- [`sim-ui.js`](../sim-ui.js): the 3D view and the tools.

Tests: `node --test tests/*.test.js`.

## Hands on: tap, drag, snap, join

Everything starts from the piece itself:

- **Tap a piece** to choose it. A row of buttons appears in the view.
- **Drag it** to move it across the floor (from the front or side view, it moves in that view's plane). Switch the drag with the buttons:
  - **Up / down** lifts or lowers it.
  - **Tilt** leans it (drag up–down and left–right), turning about its middle.
  - **Spin** turns it about the upright line through its middle; it clicks to every 5°, and to square at 90°.
  - **With joined pieces** moves, lifts or spins everything fixed to it, as one.
  - **Drop ↓** lets it fall until it rests on something, or on the floor.
- **Magnets:** faces that come close snap together, so a top lands exactly on its legs, and edges line up flush. A magnet never pushes a piece into another one.
- **Joining:** when you let go and the piece touches a new one, the view asks how to fix them together (screws, nails, dowels, bolts, glue, a housing joint, a mortise, hinges, drawer runners, or leave it loose).
- **Coming apart:** if you drag a piece away from one it was fixed to, that joint is undone (and Undo puts it back).
- **Live test:** while the stress test is on, it reruns as you drag, so you see the verdict change with every move.
- **On a computer:** arrow keys move the chosen piece by the step, and Page Up / Page Down lift it.

## What you can do

- **Start from** a slanted writing desk, a small stool, a book shelf, a book stand, a cabinet with a door and a drawer, a rocking stool, or nothing. Undo and redo go back 60 steps. The design is saved on the device.
- **Add pieces** from timber-shop sizes:
  - 2″×2″ battens
  - 1″×3″ and 1″×4″ rails
  - 5″ planks
  - 18 mm boards
  - 12 mm and 6 mm plywood

  The woods are teak, sal, rubberwood, mango, pine, plywood and MDF, each with its real density, strength and stiffness.
- **Shapes:** a board; a round rod (Ø12 to Ø32: rungs, rails, handles, knobs); or a curved piece, cut to an arc from a wider board (rockers, arches). The cut list says how wide a board the curve needs and how to draw it.
- **Shape each piece:**
  - length, width and thickness, in mm with steppers (and inches shown)
  - flat, on edge or upright
  - turned 90°
  - tilted either way, and spun, in degrees
  - its position, to 1 mm
- **Drill:** through the face, into the edge, or into either end, with bits from a 3 mm pilot to a 35 mm Forstner, through or to a depth.
- **Cut:** slots and notches from either face or edge, and angled ends (so a slope sits flat or a leg sits plumb). Cuts are real: the wood is taken away in 3D, holes go through (you can see the floor through them) or stop at their depth, and the desk's leg tops are cut to its slope.
- **Moving parts:** hinges and drawer runners are joints that move. A hinged door swings on its outer corner, with its knob; a drawer slides out with its whole box. Open them with the button in the view or the slider in the piece's panel, then test: an open door or a pulled-out drawer moves the weight forward, so it tips more easily.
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
   - Holes drilled through the middle of the span weaken it, and so does a slot cut there: it leaves less depth.
   - A round rod uses the circle's section, weaker than the square it fits in.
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
6. **Tipping (and rocking):** for each group of pieces that hang together, the weight (with the load) must sit over its own feet.
   - It reports the sideways push at the top that would tip it.
   - It calls the design tippy if a push under a tenth of its weight would do it.
   - Two side frames that aren't joined across are caught here.
   - Curved runners rock: it settles back if its weight sits below the middle of the curve (the arc's radius), and rolls over if not.
   - Doors and drawers count where they are: open, they shift the weight.
7. **Wobble (racking), left-right and front-back:** a frame needs a panel, a slanting brace, or cut joints at the legs.
   - Screws alone wobble.
8. **Pieces passing through each other** (after a move, or a door opening into something) are pointed out.
9. **The most it can take:** every stress grows in line with the load, so the test reports the load at which the first piece or joint reaches its limit, and which one.

## Not yet

- **Pieces bent by steaming** (the curve is cut from a board, not bent).
- **Round holes for round rods:** a rod's joint is cut as a mortise.
- **Notches in round rods** are listed, but not carved in 3D.
