/** Colt Python, millimetres, gun space: y=0 bore, z=0 trigger face, -z muzzle. */
export const D = {
  breech: 6.0, cylRear: 4.4, cylFront: -35.2, winFront: -36.3, frameFront: -46.0,
  cylR: 19.7, axisY: -12.7, chR: 12.7, chamber: 4.86, stroke: 23,
  barrel: { std: 152.4, snub: 63.5 }, barrelBack: -35.4, barR: 9.5, lugR: 7.6, lugY: -12.9, bore: 4.52,
  strapTop: 15.2, ribW: 8.4, sightY: 22.2, hinge: [-3.5, -37.5], swing: 95,
  hammer: [25, -21], trigger: [6.5, -36.5],
};
export const mz = (snub) => D.barrelBack - D.barrel[snub ? 'snub' : 'std'];
export const rodTip = (snub) => (snub ? -78 : -86);
