// One shared map. Metres. Player looks toward -Z (downrange). World and target modules place things from these numbers.
export const LAYOUT = {
  spawn: { x: 0, z: 2.6, yaw: 0 },
  bounds: { x: [-80, 98], z: [-130, 62] },                      // walkable area
  firingLine: { x: [-16, 16], z: [0, 7], lanes: [-12.6, -9, -5.4, -1.8, 1.8, 5.4, 9, 12.6], benchZ: 0.6 }, // roofed shed, open downrange
  markers: [10, 25, 50, 100, 150, 200, 300, 400, 500, 600, 800], // distance boards at x = +-18
  range: {
    paper: { x: [-14.5, -7], z: [-25, -7] },                     // paper silhouettes on frames (7, 10, 15, 25 m)
    steelNear: { x: [-5.5, 5.5], z: [-50, -10] },                // plate rack, poppers, IPSC steel, tree, swingers
    mover: { x: [7, 17], z: -34 },                               // moving target on a cable/rail
    breakables: { x: [7, 14.5], z: [-16, -10] },                 // bottles, cans, melons, tyres, gel block on tables and barrels
    popups: { x: [-17, 17], z: [-300, -50] },                    // military pop-up silhouettes: 50,75,100,150,200,250,300
    gongs: { x: [-34, 34], z: [-800, -400] },                    // long-range steel on the hillside: 400,500,600,800
  },
  killhouse: { x: [-64, -30], z: [-50, -14] },                    // shoot house, entrance on its +X side (x=-30, z=-32)
  battlefield: { x: [30, 94], z: [-112, 6] },                     // wrecks, trench, craters, wire
  base: { x: [-44, 48], z: [10, 60] },                            // containers, hesco, tents, tower, vehicles behind the line
  trench: { width: 1.7, depth: 1.75, path: [[36, -22], [44, -30], [47, -42], [56, -50], [60, -63], [71, -70], [84, -72]] },
  craters: [[40, -60, 3.4, 1.2], [52, -26, 2.6, 0.9], [66, -44, 4.6, 1.6], [75, -92, 5.2, 1.7], [48, -84, 3.0, 1.0], [84, -50, 3.6, 1.2], [60, -100, 2.8, 1.0], [70, -18, 3.2, 1.1], [88, -100, 2.4, 0.8], [35, -98, 3.8, 1.3], [-11, -122, 2.6, 0.8], [14, -176, 3.2, 1.1], [-6, -228, 3.8, 1.2]],
  sideBerms: { x: 25, z: [-330, -56], height: 3.4, halfWidth: 6 },
};
