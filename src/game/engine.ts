import { CHAMBERS } from "./chambers";
import type {
  BeamSegment,
  BoardEntity,
  ChamberConfig,
  Dir,
  GameState,
  GridPos,
  LyraAdvice,
  SentinelState
} from "./types";

export const DIR_DX: Record<Dir, number> = { 0: 0, 1: 1, 2: 0, 3: -1 };
export const DIR_DY: Record<Dir, number> = { 0: -1, 1: 0, 2: 1, 3: 0 };

export function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function manhattan(a: GridPos, b: GridPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function isInBounds(chamber: ChamberConfig, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < chamber.width && y < chamber.height;
}

export function getEntityAt(entities: BoardEntity[], x: number, y: number): BoardEntity | undefined {
  return entities.find((e) => e.x === x && e.y === y);
}

export function isWalkable(chamber: ChamberConfig, entities: BoardEntity[], x: number, y: number): boolean {
  if (!isInBounds(chamber, x, y)) return false;
  const tile = chamber.tiles[y][x];
  if (tile === "void" || tile === "pillar") return false;
  const ent = getEntityAt(entities, x, y);
  if (ent) return false;
  return true;
}

/**
 * Reflect a beam direction off a 45-degree double-sided prism mirror.
 * dir % 2 === 0 ('/'):  N(0)<->E(1), S(2)<->W(3)
 * dir % 2 === 1 ('\'): N(0)<->W(3), S(2)<->E(1)
 */
export function reflectPrism(inDir: Dir, prismDir: Dir): Dir {
  const slash = prismDir % 2 === 0;
  if (slash) {
    switch (inDir) {
      case 0: return 1;
      case 1: return 0;
      case 2: return 3;
      case 3: return 2;
    }
  } else {
    switch (inDir) {
      case 0: return 3;
      case 3: return 0;
      case 1: return 2;
      case 2: return 1;
    }
  }
}

export function computeBeams(
  chamber: ChamberConfig,
  entities: BoardEntity[]
): { beams: BeamSegment[]; poweredMonolithIds: Set<string> } {
  const beams: BeamSegment[] = [];
  const poweredMonolithIds = new Set<string>();
  const visitedRays = new Set<string>();

  const queue: { x: number; y: number; dir: Dir }[] = [];
  for (const ent of entities) {
    if (ent.kind === "emitter") {
      queue.push({ x: ent.x, y: ent.y, dir: ent.dir });
    }
  }

  let safety = 0;
  while (queue.length > 0 && safety < 200) {
    safety++;
    const ray = queue.shift()!;
    const rayKey = `${ray.x},${ray.y},${ray.dir}`;
    if (visitedRays.has(rayKey)) continue;
    visitedRays.add(rayKey);

    let cx = ray.x;
    let cy = ray.y;
    const dx = DIR_DX[ray.dir];
    const dy = DIR_DY[ray.dir];

    while (true) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isInBounds(chamber, nx, ny)) {
        if (cx !== ray.x || cy !== ray.y) {
          beams.push({ fromX: ray.x, fromY: ray.y, toX: cx, toY: cy, dir: ray.dir });
        }
        break;
      }

      const tile = chamber.tiles[ny][nx];
      if (tile === "pillar" || tile === "void") {
        // Beam stops at the face of the obstacle
        beams.push({
          fromX: ray.x,
          fromY: ray.y,
          toX: cx + dx * 0.45,
          toY: cy + dy * 0.45,
          dir: ray.dir
        });
        break;
      }

      const hit = getEntityAt(entities, nx, ny);
      if (hit) {
        beams.push({ fromX: ray.x, fromY: ray.y, toX: nx, toY: ny, dir: ray.dir });
        if (hit.kind === "prism") {
          const outDir = reflectPrism(ray.dir, hit.dir);
          queue.push({ x: nx, y: ny, dir: outDir });
        } else if (hit.kind === "splitter") {
          const leftDir = ((ray.dir + 3) % 4) as Dir;
          const rightDir = ((ray.dir + 1) % 4) as Dir;
          queue.push({ x: nx, y: ny, dir: leftDir });
          queue.push({ x: nx, y: ny, dir: rightDir });
        } else if (hit.kind === "monolith") {
          poweredMonolithIds.add(hit.id);
        }
        break;
      }

      cx = nx;
      cy = ny;
    }
  }

  return { beams, poweredMonolithIds };
}

export function computeVisionTiles(
  chamber: ChamberConfig,
  entities: BoardEntity[],
  sx: number,
  sy: number,
  dir: Dir,
  range: number
): GridPos[] {
  const result: GridPos[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number) => {
    const k = posKey(x, y);
    if (!seen.has(k)) {
      seen.add(k);
      result.push({ x, y });
    }
  };

  // Forward scan ray + adjacent peripheral cells 1 step ahead
  const dx = DIR_DX[dir];
  const dy = DIR_DY[dir];
  const leftDir = ((dir + 3) % 4) as Dir;
  const rightDir = ((dir + 1) % 4) as Dir;

  for (let step = 1; step <= range; step++) {
    const tx = sx + dx * step;
    const ty = sy + dy * step;
    if (!isInBounds(chamber, tx, ty)) break;
    const tile = chamber.tiles[ty][tx];
    if (tile === "pillar" || tile === "void") break;
    add(tx, ty);

    // Peripheral wing at step >= 2 if not blocked by pillar
    if (step >= 2 && step <= range) {
      for (const side of [leftDir, rightDir]) {
        const px = tx + DIR_DX[side];
        const py = ty + DIR_DY[side];
        if (isInBounds(chamber, px, py)) {
          const pt = chamber.tiles[py][px];
          const ent = getEntityAt(entities, px, py);
          if (pt !== "pillar" && pt !== "void" && !ent) {
            add(px, py);
          }
        }
      }
    }
  }

  // Immediate proximity sensor (standing right next to sentinel in front/sides)
  return result;
}

function dirBetween(from: GridPos, to: GridPos, fallback: Dir): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx > 0) return 1;
    if (dx < 0) return 3;
  } else {
    if (dy > 0) return 2;
    if (dy < 0) return 0;
  }
  return fallback;
}

/**
 * BFS shortest path on the grid (returns first step from `from` toward `to`).
 */
export function nextStepToward(
  chamber: ChamberConfig,
  entities: BoardEntity[],
  from: GridPos,
  to: GridPos
): GridPos {
  if (from.x === to.x && from.y === to.y) return from;
  const queue: { pos: GridPos; firstStep: GridPos | null }[] = [{ pos: from, firstStep: null }];
  const visited = new Set<string>([posKey(from.x, from.y)]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of [0, 1, 2, 3] as Dir[]) {
      const nx = cur.pos.x + DIR_DX[d];
      const ny = cur.pos.y + DIR_DY[d];
      if (!isInBounds(chamber, nx, ny)) continue;
      const k = posKey(nx, ny);
      if (visited.has(k)) continue;
      const reachedGoal = nx === to.x && ny === to.y;
      if (!reachedGoal && !isWalkable(chamber, entities, nx, ny)) continue;
      const first = cur.firstStep ?? { x: nx, y: ny };
      if (reachedGoal) return first;
      visited.add(k);
      queue.push({ pos: { x: nx, y: ny }, firstStep: first });
    }
  }
  return from;
}

function predictSentinelNext(
  chamber: ChamberConfig,
  entities: BoardEntity[],
  sentinel: SentinelState
): GridPos {
  const { belief } = sentinel;
  if (belief.mode === "investigate" && belief.investigateTarget) {
    return nextStepToward(chamber, entities, { x: sentinel.x, y: sentinel.y }, belief.investigateTarget);
  }
  if (belief.mode === "guard_prism") {
    const prisms = entities.filter((e) => e.kind === "prism");
    if (prisms.length > 0) {
      // Orbit nearest prism
      const target = prisms[0];
      return nextStepToward(chamber, entities, { x: sentinel.x, y: sentinel.y }, { x: target.x, y: target.y });
    }
  }
  const nextIdx = (sentinel.patrolIndex + 1) % sentinel.patrol.length;
  return sentinel.patrol[nextIdx];
}

function createSentinel(chamber: ChamberConfig, entities: BoardEntity[]): SentinelState | null {
  if (!chamber.sentinel) return null;
  const cfg = chamber.sentinel;
  const range = cfg.baseSweepRange ?? 3;
  const s: SentinelState = {
    id: cfg.id,
    x: cfg.start.x,
    y: cfg.start.y,
    dir: cfg.dir,
    patrol: cfg.patrol.map((p) => ({ ...p })),
    patrolIndex: 0,
    belief: {
      mode: "patrol",
      suspicion: 0,
      decoyHabituation: 0,
      investigateTarget: null,
      investigateTimer: 0,
      adaptationLabel: "PATTERN: STANDARD PATROL",
      playerPrismClicks: 0,
      playerStealthMoves: 0,
      sweepRange: range
    },
    visionTiles: [],
    predictedNext: cfg.patrol[1 % cfg.patrol.length]
  };
  s.visionTiles = computeVisionTiles(chamber, entities, s.x, s.y, s.dir, s.belief.sweepRange);
  s.predictedNext = predictSentinelNext(chamber, entities, s);
  return s;
}

function computeBloomedTiles(chamber: ChamberConfig, entities: BoardEntity[]): string[] {
  const bloomed = new Set<string>();
  for (const ent of entities) {
    if (ent.kind === "monolith" && ent.powered) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) <= 2) {
            const tx = ent.x + dx;
            const ty = ent.y + dy;
            if (isInBounds(chamber, tx, ty) && chamber.tiles[ty][tx] !== "void") {
              bloomed.add(posKey(tx, ty));
            }
          }
        }
      }
    }
  }
  return Array.from(bloomed);
}

export function createInitialGameState(
  chamberIndex = 0,
  carry?: {
    history: GameState["history"];
    totalTurns: number;
    totalHits: number;
    maxAdaptation: number;
    startedAtMs: number;
  }
): GameState {
  const chamber = CHAMBERS[chamberIndex];
  const entities: BoardEntity[] = chamber.entities.map((e) => ({ ...e, powered: false }));
  const { beams, poweredMonolithIds } = computeBeams(chamber, entities);
  for (const e of entities) {
    if (e.kind === "monolith") e.powered = poweredMonolithIds.has(e.id);
  }
  const monoliths = entities.filter((e) => e.kind === "monolith");
  const gateOpen = monoliths.length > 0 && monoliths.every((m) => m.powered);
  const sentinel = createSentinel(chamber, entities);

  return {
    chamberIndex,
    chamber,
    player: { ...chamber.playerStart },
    playerDir: 1,
    shield: 2,
    turns: 0,
    decoysUsed: 0,
    decoyCooldown: 0,
    lastDecoyPos: null,
    entities,
    beams,
    sentinel,
    gateOpen,
    bloomedTiles: computeBloomedTiles(chamber, entities),
    lyra: {
      message: chamber.introLine,
      highlightPos: null,
      kind: "info"
    },
    status: "playing",
    history: carry?.history ?? [],
    totalTurns: carry?.totalTurns ?? 0,
    totalHits: carry?.totalHits ?? 0,
    maxAdaptation: carry?.maxAdaptation ?? 0,
    startedAtMs: carry?.startedAtMs ?? Date.now(),
    completedAtMs: null
  };
}

/**
 * LYRA-AI Symbolic Tactical Solver:
 * Evaluates all 2^N prism mirror states (N <= 5, max 32 combinations)
 * to identify the exact prism that still needs rotation to power all monoliths!
 */
export function computeLyraAdvice(state: GameState): LyraAdvice {
  if (state.gateOpen) {
    return {
      message:
        "LYRA-AI: All Seed Monoliths are awakened! Navigate to the glowing Archive Gate to advance.",
      highlightPos: { ...state.chamber.gatePos },
      kind: "success"
    };
  }

  // Check immediate Sentinel danger
  if (state.sentinel) {
    const inVision = state.sentinel.visionTiles.some(
      (v) => v.x === state.player.x && v.y === state.player.y
    );
    if (inVision) {
      return {
        message:
          "LYRA-AI: WARNING — You are inside the Archivist's scan cone! Duck behind a stone pillar or trigger a Decoy Pulse [Space].",
        highlightPos: { x: state.sentinel.x, y: state.sentinel.y },
        kind: "warning"
      };
    }
  }

  const prisms = state.entities.filter((e) => e.kind === "prism" && e.rotatable);
  const totalMonoliths = state.entities.filter((e) => e.kind === "monolith").length;
  const n = prisms.length;

  let bestSolutionMask: number | null = null;
  let bestDiff = Infinity;

  for (let mask = 0; mask < (1 << n); mask++) {
    const testEntities = state.entities.map((e) => {
      const idx = prisms.findIndex((p) => p.id === e.id);
      if (idx === -1) return e;
      const targetParity = (mask >> idx) & 1;
      return { ...e, dir: targetParity as Dir };
    });

    const { poweredMonolithIds } = computeBeams(state.chamber, testEntities);
    if (poweredMonolithIds.size === totalMonoliths) {
      let diff = 0;
      for (let i = 0; i < n; i++) {
        if ((prisms[i].dir % 2) !== ((mask >> i) & 1)) diff++;
      }
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSolutionMask = mask;
      }
    }
  }

  if (bestSolutionMask !== null) {
    // Pick the unaligned prism closest to the player
    let closestPrism: BoardEntity | null = null;
    let closestDist = Infinity;
    for (let i = 0; i < n; i++) {
      const neededParity = (bestSolutionMask >> i) & 1;
      if ((prisms[i].dir % 2) !== neededParity) {
        const d = manhattan(state.player, prisms[i]);
        if (d < closestDist) {
          closestDist = d;
          closestPrism = prisms[i];
        }
      }
    }
    if (closestPrism) {
      const adj = closestDist <= 1;
      return {
        message: adj
          ? `LYRA-AI: Optimal optic alignment found — click the highlighted Prism (or press R) to redirect the solar beam. (${bestDiff} rotation${bestDiff > 1 ? "s" : ""} remaining)`
          : `LYRA-AI: Move adjacent to the highlighted Prism at (${closestPrism.x + 1}, ${closestPrism.y + 1}) and rotate it. (${bestDiff} prism${bestDiff > 1 ? "s" : ""} left to align)`,
        highlightPos: { x: closestPrism.x, y: closestPrism.y },
        kind: "hint"
      };
    }
  }

  return {
    message: "LYRA-AI: Align the solar prisms to route sunlight into every Seed Monolith.",
    highlightPos: null,
    kind: "info"
  };
}

function updateBeamsAndMonoliths(state: GameState): { newlyPowered: number } {
  const prevPowered = state.entities.filter((e) => e.kind === "monolith" && e.powered).length;
  const { beams, poweredMonolithIds } = computeBeams(state.chamber, state.entities);
  state.beams = beams;
  for (const e of state.entities) {
    if (e.kind === "monolith") {
      e.powered = poweredMonolithIds.has(e.id);
    }
  }
  const nowPowered = state.entities.filter((e) => e.kind === "monolith" && e.powered).length;
  const totalMonoliths = state.entities.filter((e) => e.kind === "monolith").length;
  state.gateOpen = totalMonoliths > 0 && nowPowered === totalMonoliths;
  state.bloomedTiles = computeBloomedTiles(state.chamber, state.entities);
  return { newlyPowered: Math.max(0, nowPowered - prevPowered) };
}

function stepSentinel(state: GameState): { hitPlayer: boolean; sentinelSpotted: boolean } {
  const s = state.sentinel;
  if (!s) return { hitPlayer: false, sentinelSpotted: false };

  const b = s.belief;

  // Adaptive utility AI: adjust sweep range & behavior based on player habits
  const baseRange = state.chamber.sentinel?.baseSweepRange ?? 3;
  if (b.decoyHabituation >= 2) {
    b.sweepRange = Math.min(4, baseRange + 1);
    b.adaptationLabel = "ADAPTED: DECOY RESISTANT (+SWEEP)";
  } else if (b.playerPrismClicks >= 2 && b.suspicion >= 30) {
    b.sweepRange = Math.min(4, baseRange + 1);
    b.adaptationLabel = "ADAPTING: EXPANDING OPTIC SWEEP";
  } else if (b.mode === "investigate") {
    b.adaptationLabel = "INVESTIGATING ACOUSTIC SIGNAL";
  } else if (b.suspicion >= 50) {
    b.adaptationLabel = "ALERT: TRACKING INTRUDER";
  } else {
    b.adaptationLabel = "PATTERN: STANDARD PATROL";
  }

  let nextPos: GridPos = { x: s.x, y: s.y };

  if (b.mode === "investigate" && b.investigateTarget) {
    if (s.x === b.investigateTarget.x && s.y === b.investigateTarget.y) {
      // Arrived at decoy site: scan around then return to patrol
      s.dir = ((s.dir + 1) % 4) as Dir;
      b.investigateTimer--;
      if (b.investigateTimer <= 0) {
        b.mode = "patrol";
        b.investigateTarget = null;
      }
    } else {
      nextPos = nextStepToward(state.chamber, state.entities, { x: s.x, y: s.y }, b.investigateTarget);
      s.dir = dirBetween({ x: s.x, y: s.y }, nextPos, s.dir);
      s.x = nextPos.x;
      s.y = nextPos.y;
      b.investigateTimer--;
      if (b.investigateTimer <= 0) {
        b.mode = "patrol";
        b.investigateTarget = null;
      }
    }
  } else {
    // Standard patrol (or resume nearest patrol waypoint)
    const nextIdx = (s.patrolIndex + 1) % s.patrol.length;
    const wp = s.patrol[nextIdx];
    if (manhattan({ x: s.x, y: s.y }, wp) <= 1) {
      s.dir = dirBetween({ x: s.x, y: s.y }, wp, s.dir);
      s.x = wp.x;
      s.y = wp.y;
      s.patrolIndex = nextIdx;
    } else {
      nextPos = nextStepToward(state.chamber, state.entities, { x: s.x, y: s.y }, wp);
      s.dir = dirBetween({ x: s.x, y: s.y }, nextPos, s.dir);
      s.x = nextPos.x;
      s.y = nextPos.y;
    }
    b.suspicion = Math.max(0, b.suspicion - 6);
  }

  s.visionTiles = computeVisionTiles(state.chamber, state.entities, s.x, s.y, s.dir, b.sweepRange);
  s.predictedNext = predictSentinelNext(state.chamber, state.entities, s);

  const collided = s.x === state.player.x && s.y === state.player.y;
  const inVision = s.visionTiles.some((v) => v.x === state.player.x && v.y === state.player.y);

  if (collided || inVision) {
    b.suspicion = Math.min(100, b.suspicion + 45);
    b.mode = "investigate";
    b.investigateTarget = { ...state.player };
    b.investigateTimer = 2;
    state.maxAdaptation = Math.max(state.maxAdaptation, b.suspicion);
    state.shield = Math.max(0, state.shield - 1);
    state.totalHits++;
    if (state.shield <= 0) {
      state.status = "caught";
    }
    return { hitPlayer: true, sentinelSpotted: true };
  }

  state.maxAdaptation = Math.max(state.maxAdaptation, b.suspicion);
  return { hitPlayer: false, sentinelSpotted: false };
}

export interface ActionResult {
  moved?: boolean;
  rotatedPrismId?: string;
  decoyEmitted?: boolean;
  newlyPowered?: number;
  gateJustOpened?: boolean;
  hitPlayer?: boolean;
  chamberCleared?: boolean;
  chapterCompleted?: boolean;
}

export function canPlayerMoveTo(state: GameState, tx: number, ty: number): boolean {
  if (state.status !== "playing") return false;
  if (manhattan(state.player, { x: tx, y: ty }) !== 1) return false;
  return isWalkable(state.chamber, state.entities, tx, ty);
}

export function movePlayer(state: GameState, tx: number, ty: number): ActionResult {
  if (!canPlayerMoveTo(state, tx, ty)) return {};

  state.playerDir = dirBetween(state.player, { x: tx, y: ty }, state.playerDir);
  state.player = { x: tx, y: ty };
  state.turns++;
  state.totalTurns++;
  if (state.decoyCooldown > 0) state.decoyCooldown--;
  if (state.sentinel) state.sentinel.belief.playerStealthMoves++;

  // Check if reached open Archive Gate
  if (
    state.gateOpen &&
    state.player.x === state.chamber.gatePos.x &&
    state.player.y === state.chamber.gatePos.y
  ) {
    return completeChamber(state);
  }

  const { hitPlayer } = stepSentinel(state);
  if (hitPlayer && state.status === "playing") {
    state.lyra = {
      message:
        "LYRA-AI: Archivist scan grazed our hull! Integrity Shield absorbed the pulse — break line of sight behind a pillar!",
      highlightPos: state.sentinel ? { x: state.sentinel.x, y: state.sentinel.y } : null,
      kind: "warning"
    };
  }

  return { moved: true, hitPlayer };
}

export function canRotatePrism(state: GameState, prismId: string): boolean {
  if (state.status !== "playing") return false;
  const ent = state.entities.find((e) => e.id === prismId && e.kind === "prism" && e.rotatable);
  if (!ent) return false;
  return manhattan(state.player, ent) <= 1;
}

export function rotatePrism(state: GameState, prismId: string): ActionResult {
  if (!canRotatePrism(state, prismId)) return {};
  const ent = state.entities.find((e) => e.id === prismId)!;
  const wasGateOpen = state.gateOpen;

  ent.dir = ((ent.dir + 1) % 4) as Dir;
  state.turns++;
  state.totalTurns++;
  if (state.decoyCooldown > 0) state.decoyCooldown--;
  if (state.sentinel) {
    state.sentinel.belief.playerPrismClicks++;
    state.sentinel.belief.suspicion = Math.min(100, state.sentinel.belief.suspicion + 12);
  }

  const { newlyPowered } = updateBeamsAndMonoliths(state);
  const gateJustOpened = !wasGateOpen && state.gateOpen;

  if (gateJustOpened) {
    state.lyra = {
      message:
        "LYRA-AI: Resonance achieved! The Archive Gate has unsealed — guide AURA-0 through the portal.",
      highlightPos: { ...state.chamber.gatePos },
      kind: "success"
    };
  } else if (newlyPowered > 0) {
    state.lyra = {
      message:
        "LYRA-AI: A Seed Monolith has bloomed! One more monolith remains to unseal the Archive Gate.",
      highlightPos: null,
      kind: "success"
    };
  }

  const { hitPlayer } = stepSentinel(state);
  return {
    rotatedPrismId: prismId,
    newlyPowered,
    gateJustOpened,
    hitPlayer
  };
}

export function emitAcousticDecoy(state: GameState): ActionResult {
  if (state.status !== "playing" || !state.sentinel || state.decoyCooldown > 0) return {};

  state.decoysUsed++;
  state.decoyCooldown = 3;
  state.lastDecoyPos = { ...state.player };
  state.turns++;
  state.totalTurns++;

  const b = state.sentinel.belief;
  b.decoyHabituation++;
  b.suspicion = Math.min(100, b.suspicion + 20);
  b.mode = "investigate";
  b.investigateTarget = { ...state.player };
  // Habituation: first decoy holds attention for 3 turns, later decoys shorter as AI adapts!
  b.investigateTimer = Math.max(1, 4 - b.decoyHabituation);

  const { hitPlayer } = stepSentinel(state);

  state.lyra = {
    message:
      b.decoyHabituation >= 2
        ? "LYRA-AI: Caution — the Archivist is habituating to acoustic decoys and expanding its optic sweep!"
        : "LYRA-AI: Acoustic pulse emitted. The Archivist is diverting to investigate your last coordinates — move now!",
    highlightPos: { x: state.sentinel.x, y: state.sentinel.y },
    kind: b.decoyHabituation >= 2 ? "warning" : "info"
  };

  return { decoyEmitted: true, hitPlayer };
}

function completeChamber(state: GameState): ActionResult {
  state.history.push({
    chamberId: state.chamber.id,
    turns: state.turns,
    decoysUsed: state.decoysUsed,
    hitsTaken: 2 - state.shield,
    adaptationPeak: state.sentinel?.belief.suspicion ?? 0
  });

  if (state.chamberIndex + 1 >= CHAMBERS.length) {
    state.status = "chapter_complete";
    state.completedAtMs = Date.now();
    state.lyra = {
      message: "LYRA-AI: The Solstice Archive is awake. End of Chapter Zero.",
      highlightPos: null,
      kind: "success"
    };
    return { moved: true, chamberCleared: true, chapterCompleted: true };
  }

  state.status = "chamber_clear";
  state.lyra = {
    message: `LYRA-AI: ${state.chamber.title} restored! Proceeding to ${CHAMBERS[state.chamberIndex + 1].code}.`,
    highlightPos: null,
    kind: "success"
  };
  return { moved: true, chamberCleared: true };
}

export function advanceToNextChamber(state: GameState): GameState {
  const nextIdx = Math.min(CHAMBERS.length - 1, state.chamberIndex + 1);
  return createInitialGameState(nextIdx, {
    history: state.history,
    totalTurns: state.totalTurns,
    totalHits: state.totalHits,
    maxAdaptation: state.maxAdaptation,
    startedAtMs: state.startedAtMs
  });
}

export function restartCurrentChamber(state: GameState): GameState {
  return createInitialGameState(state.chamberIndex, {
    history: state.history,
    totalTurns: state.totalTurns,
    totalHits: state.totalHits,
    maxAdaptation: state.maxAdaptation,
    startedAtMs: state.startedAtMs
  });
}
