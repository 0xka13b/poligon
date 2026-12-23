const IN = 0.0254;
/** Real dimensions, gun space (bore axis y=0, trigger face z=0). */
export const D = {
  FRONT: -0.172, REAR: 0.026, TOP: 0.0172, BOTTOM: -0.0428, HALF: 0.0159,
  BOLT_FACE: -0.150, TRAVEL: 0.095,
  TUBE_Y: -0.0285, TUBE_R: 0.0127, TUBE_END: -0.447,
  BARREL: { std: 18.5 * IN, long: 28 * IN, breach: 14 * IN }, BORE: 0.00926, OD: 0.0107, THREAD: 0.0101,
  PORT: [-0.1500, -0.0785, -0.0095, 0.0118], LOAD: [-0.1600, -0.0800, 0.0121],
  FOREND: [-0.436, -0.272],
  RAIL_TOP: 0.0262, SIGHT: 0.0385, RIB_TOP: 0.0192,
  SHELL: 0.060, SLOT0: -0.1570, SLOT_PITCH: 0.0232, SLOT_X: -0.0306, SLOT_Y: -0.0500,
};
