// The castle's floor plan: where each part of the academy stands. The files
// that build the parts (academy*.ts) and the scripts that walk through them
// all take their numbers from here.
//
// North is -z, up is +y, everything in meters. The storeys are STOREY apart.
//
//                          Ravenhand Tower <- bridge
//        Great     Snakerins   Library ...    |bridge|
//        Hall   <  antechamber  main building  East Range
//                  Liondor     (Hall of      Grand Staircase
//                               Trials)
//    west ward  |          plaza court         |   east ward

export const STOREY = 7.6;
export const L1 = STOREY; // the old upper floor: Common Room, Library, Potions
export const L2 = STOREY * 2;
export const L3 = STOREY * 3; // the roof walk and the bridge to Ravenhand Tower
export const CELLAR = -6.6; // the floor of everything under the castle

// All the ground there is: past its edges are the cliffs.
export const GROUNDS = { x0: -104, x1: 70, z0: -112, z1: 38 };
// The walled court with the plaza and the portals, south of the castle.
export const COURT = 38; // x = +-COURT, and z = COURT
export const COURT_GATE = -16; // z of the archways in its side walls

// The main building (academy.ts): the oldest part, in the middle.
export const MAIN = { half: 30, front: -28, mid: -50, back: -76 };

// The room between the Hall of Trials and the Great Hall, filling the gap
// between two house towers.
export const ANTE = { x0: -42, x1: -30, z0: -66, z1: -37, door: -43.5 };
// Upstairs, a bridge runs across it.
export const ANTE_BRIDGE = { z0: -54.5, z1: -51.1 };

// The Great Hall. x0..x1 and z +- half are its inside.
export const HALL = { x0: -91.2, x1: -42.6, z: -51.5, half: 11.4, wall: 0.8, eaves: 15.2, ridge: 33, bays: 6, dais: -81.5, daisHigh: 0.75, gallery: -47.2 };

// The Grand Staircase: a square tower with a hollow middle. half: outside.
export const STAIRS = { x: 42, z: -39, half: 12, wall: 1, ring: 3.3, top: 43 };
// The wing behind it.
export const RANGE = { x0: 30, x1: 54, z0: -66, z1: -51 };
// The bridge from its roof to Ravenhand Tower.
export const BRIDGE = { x: 48.2, half: 2, z0: -94.8, z1: -66 };

// Ravenhand Tower, the tallest. r: outside; the turret with its stairs stands
// against its east side.
export const RAVEN = { x: 36, z: -98, r: 9, wall: 1, floor: 44, gallery: 48.6, top: 53.6, turret: { x: 48.2, r: 3.7, wall: 0.55 } };
