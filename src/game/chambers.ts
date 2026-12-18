import type { ChamberConfig, TileKind } from "./types";

function parseGrid(rows: string[]): TileKind[][] {
  return rows.map((row) =>
    row.split("").map((ch): TileKind => {
      switch (ch) {
        case "#":
          return "pillar";
        case "G":
          return "gate";
        case " ":
          return "void";
        default:
          return "floor";
      }
    })
  );
}

/**
 * Three handcrafted, mathematically verified Chapter Zero chambers.
 * Coordinate system: x = column (0..width-1, East = +x), y = row (0..height-1, South = +y).
 *
 * Mirror reflection rules:
 *   dir % 2 === 0 ('/' mirror):  E(1)->N(0), S(2)->W(3), W(3)->S(2), N(0)->E(1)
 *   dir % 2 === 1 ('\' mirror): E(1)->S(2), N(0)->W(3), W(3)->N(0), S(2)->E(1)
 *
 * Splitter rule:
 *   Incoming beam splits perpendicularly: (dir + 1) % 4 and (dir + 3) % 4.
 */
export const CHAMBERS: ChamberConfig[] = [
  {
    id: 1,
    code: "CHAMBER 01",
    title: "The Awakening",
    subtitle: "Restore the First Seed Monolith",
    introLine:
      "LYRA-AI: Helios Emitter online. Rotate the bronze prisms to channel sunlight around the fallen column into the Seed Monolith.",
    width: 7,
    height: 6,
    tiles: parseGrid([
      ".......",
      "..#....",
      "......G",
      "...#...",
      ".......",
      "......."
    ]),
    playerStart: { x: 1, y: 4 },
    gatePos: { x: 6, y: 2 },
    // Solution:
    // Emitter at (0,4) fires East -> Prism p1 at (4,4) set to '/' (dir=0) reflects North ->
    // Prism p2 at (4,1) set to '' (dir=1) reflects West? Wait: N(0) hits '/' (dir=0) -> E(1)!
    // Let's trace:
    // Emitter (0,4) dir=1 (E) -> hits p1 (4,4).
    // If p1 is '/' (dir=0): E(1) -> N(0). Beam travels North along x=4 to y=1.
    // At (4,1), p2 is '/' (dir=0): N(0) -> E(1). Beam travels East along y=1 to Monolith at (6,1)!
    // Start p1 at dir=1 ('') and p2 at dir=1 ('') so player must rotate both prisms!
    entities: [
      { id: "e1", kind: "emitter", x: 0, y: 4, dir: 1 },
      { id: "p1", kind: "prism", x: 4, y: 4, dir: 1, rotatable: true },
      { id: "p2", kind: "prism", x: 4, y: 1, dir: 1, rotatable: true },
      { id: "m1", kind: "monolith", x: 6, y: 1, dir: 0, powered: false }
    ],
    parTurns: 10
  },
  {
    id: 2,
    code: "CHAMBER 02",
    title: "The Watchful Archivist",
    subtitle: "Outsmart the Adaptive Sentinel",
    introLine:
      "LYRA-AI: An Archivist Sentinel patrols this sanctum. Use stone pillars for cover, or emit an Acoustic Decoy [Space] to draw its gaze while aligning the prisms.",
    width: 8,
    height: 7,
    tiles: parseGrid([
      ".......G",
      "..#..#..",
      "........",
      "...#....",
      "........",
      "..#..#..",
      "........"
    ]),
    playerStart: { x: 0, y: 6 },
    gatePos: { x: 7, y: 0 },
    // Solution:
    // Emitter at (0,2) fires East (dir=1) -> p1 at (5,2)
    // p1 at (5,2) set to '' (dir=1): E(1) -> S(2) down x=5 to (5,4)
    // Wait: (5,5) is pillar, (5,4) is floor!
    // p2 at (5,4) set to '/' (dir=0): S(2) -> W(3) along y=4 to (1,4)
    // p3 at (1,4) set to '' (dir=1): W(3) -> N(0) along x=1 to Monolith at (1,0)!
    // Check pillars along path:
    //   (0,2)->(5,2): y=2 has no pillars. Clear!
    //   (5,2)->(5,4): (5,3) is floor. Clear!
    //   (5,4)->(1,4): y=4 has no pillars. Clear!
    //   (1,4)->(1,0): x=1 has no pillars (pillars are at x=2,3,5). Clear!
    // Initial dirs: p1=0 (wrong), p2=1 (wrong), p3=0 (wrong).
    entities: [
      { id: "e1", kind: "emitter", x: 0, y: 2, dir: 1 },
      { id: "p1", kind: "prism", x: 5, y: 2, dir: 0, rotatable: true },
      { id: "p2", kind: "prism", x: 5, y: 4, dir: 1, rotatable: true },
      { id: "p3", kind: "prism", x: 1, y: 4, dir: 0, rotatable: true },
      { id: "m1", kind: "monolith", x: 1, y: 0, dir: 0, powered: false }
    ],
    sentinel: {
      id: "s1",
      start: { x: 4, y: 2 },
      dir: 2,
      patrol: [
        { x: 4, y: 2 },
        { x: 4, y: 3 },
        { x: 4, y: 4 },
        { x: 3, y: 4 },
        { x: 2, y: 4 },
        { x: 2, y: 3 },
        { x: 2, y: 2 },
        { x: 3, y: 2 }
      ],
      baseSweepRange: 3
    },
    parTurns: 18
  },
  {
    id: 3,
    code: "CHAMBER 03",
    title: "Solstice Convergence",
    subtitle: "Split the Beam, Awaken the Archive",
    introLine:
      "LYRA-AI: Two Seed Monoliths remain dormant. Channel sunlight into the Quartz Splitter to awaken both shrines at once while evading the Archivist's adaptive sweep.",
    width: 9,
    height: 8,
    tiles: parseGrid([
      "....G....",
      "..#...#..",
      ".........",
      "....#....",
      ".........",
      "..#...#..",
      ".........",
      "........."
    ]),
    playerStart: { x: 4, y: 7 },
    gatePos: { x: 4, y: 0 },
    // Solution:
    // Emitter at (0,6) fires East (dir=1) -> p1 at (4,6)
    // p1 at (4,6) set to '/' (dir=0): E(1) -> N(0) up x=4 to Splitter sp1 at (4,4)!
    //   Check (4,5): floor! Clear!
    // Splitter sp1 at (4,4) receives beam going N(0) -> splits W(3) and E(1)!
    //   West branch along y=4: hits p2 at (1,4).
    //     p2 at (1,4) set to '' (dir=1): W(3) -> N(0) up x=1 to Monolith m1 at (1,1)!
    //     Check x=1: (1,3), (1,2), (1,1) are all floor! Clear!
    //   East branch along y=4: hits p3 at (7,4).
    //     p3 at (7,4) set to '/' (dir=0): E(1) -> N(0) up x=7 to Monolith m2 at (7,1)!
    //     Check x=7: (7,3), (7,2), (7,1) are all floor! Clear!
    // Initial dirs: p1=1 (wrong), p2=0 (wrong), p3=1 (wrong).
    entities: [
      { id: "e1", kind: "emitter", x: 0, y: 6, dir: 1 },
      { id: "p1", kind: "prism", x: 4, y: 6, dir: 1, rotatable: true },
      { id: "sp1", kind: "splitter", x: 4, y: 4, dir: 0 },
      { id: "p2", kind: "prism", x: 1, y: 4, dir: 0, rotatable: true },
      { id: "p3", kind: "prism", x: 7, y: 4, dir: 1, rotatable: true },
      { id: "m1", kind: "monolith", x: 1, y: 1, dir: 0, powered: false },
      { id: "m2", kind: "monolith", x: 7, y: 1, dir: 0, powered: false }
    ],
    sentinel: {
      id: "s2",
      start: { x: 4, y: 2 },
      dir: 1,
      patrol: [
        { x: 4, y: 2 },
        { x: 5, y: 2 },
        { x: 6, y: 2 },
        { x: 6, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 2 },
        { x: 4, y: 2 },
        { x: 3, y: 2 },
        { x: 2, y: 2 },
        { x: 2, y: 3 },
        { x: 3, y: 3 },
        { x: 3, y: 2 }
      ],
      baseSweepRange: 3
    },
    parTurns: 22
  }
];
