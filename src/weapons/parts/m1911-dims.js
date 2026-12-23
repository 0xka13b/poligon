const A = 16.5, S = Math.sin(A * Math.PI / 180), C = Math.cos(A * Math.PI / 180);
export const D = {
  GRIP_ANGLE: A, GRIP_Z: 0.0155, GRIP_Y: -0.0470, GRIP_LEN: 0.0740,
  MUZZLE: -0.1362, BREECH: -0.0082, BARREL_R: 0.00735, CHAMBER_R: 0.0088, BORE_R: 0.00573,
  SLIDE_F: -0.1345, SLIDE_R: 0.0530, SLIDE_W: 0.0234, SLIDE_AXIS: -0.0003, SLIDE_BOT: -0.0126, SCALLOP: -0.0975,
  TUNNEL_Y: -0.0157, TUNNEL_R: 0.0097, PLUG_R: 0.0073,
  FRAME_W: 0.0200, FRAME_F: -0.0985, FRAME_TOP: -0.01265, DUST_BOT: -0.0262,
  STOP: [-0.0178, -0.0310], HAMMER: [-0.0172, 0.0455], SEAR: [-0.0232, 0.0375], SAFETY: [-0.0225, 0.0520],
  TRAVEL: 0.0530, LOCK: 0.0475, TILT: 1.55,
  FRONT_SIGHT: -0.1220, REAR_SIGHT: 0.0430, SIGHT: 0.0160, OPTIC_Y: 0.0132, RAIL: -0.0325,
};
/** grip frame: u = rearward from the front strap, v = down along the strap -> [z, y] */
export const gp = (u, v) => [D.GRIP_Z + u * C + v * S, D.GRIP_Y + u * S - v * C];
export const ungp = (z, y) => { const a = z - D.GRIP_Z, b = y - D.GRIP_Y; return [a * C + b * S, a * S - b * C]; };
/** geometry authored as x, y = u, z = v -> gun space */
export const gripXf = { r: [90 - A, 0, 0], p: [0, D.GRIP_Y, D.GRIP_Z] };
