Stick figure exercise animations

Live in the app: 171 animations (chest, back, shoulders, arms, quads, glutes done), each shown only on the exercise it depicts.
dev/stick.js is the source. BIND (library name -> animation) and ALIAS (other names people type) live at the
bottom of it. After editing, splice it into index.html (replace from 'const STICK' to the figOf line).
Render check sheets with node: STICK.frame(name, t) returns the SVG for one moment of the rep.
Done: Chest. Next batches: Back, Shoulders, Biceps, Triceps, Quads, Glutes, Calves, Core, Grip, Cardio, Plyo, Conditioning.

Still to do: one animation per exercise for the rest of the 293, in batches by body part.

Check every new animation before it ships (render frames at 0, 0.17, 0.33 and 0.5 of the rep):
- Knees bend forward over the toes, never backward or through the floor.
- Elbows bend the way a real joint does for that lift (down under the bar on presses,
  back and up on rows, down to the sides on pulldowns, never up toward the head or ceiling
  unless the move calls for it).
- Back angle, hip height and depth look like correct form at the bottom and the top.
- The bar, dumbbell or handle travels the real path (over the mid-chest on bench, close to the
  body on hinges and rows, straight up over the shoulders on presses).
- Feet stay planted unless the exercise moves them; hands stay on the bar or floor when fixed.
- Equipment (bench angle, seat, cable, box) matches the exercise name exactly.
- Looks right in light and dark mode and at the small workout-card size.
