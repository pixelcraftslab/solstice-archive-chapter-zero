export type Dir = 0 | 1 | 2 | 3; // 0: North (-z), 1: East (+x), 2: South (+z), 3: West (-x)

export type TileKind = "void" | "floor" | "pillar" | "gate";

export type EntityKind =
  | "emitter"
  | "prism"
  | "splitter"
  | "monolith";

export interface GridPos {
  x: number;
  y: number;
}

export interface BoardEntity {
  id: string;
  kind: EntityKind;
  x: number;
  y: number;
  /**
   * For emitter: beam direction (0=N, 1=E, 2=S, 3=W).
   * For prism: 0 or 2 => '/' mirror (N<->E, S<->W); 1 or 3 => '\' mirror (N<->W, S<->E).
   * For splitter: decorative orientation (splits incoming beam perpendicularly both ways).
   * For monolith: 0.
   */
  dir: Dir;
  rotatable?: boolean;
  powered?: boolean;
}

export interface BeamSegment {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  dir: Dir;
}

export type SentinelMode = "patrol" | "investigate" | "hunt" | "guard_prism";

export interface SentinelBelief {
  mode: SentinelMode;
  suspicion: number; // 0..100
  decoyHabituation: number; // how many decoys the sentinel has witnessed
  investigateTarget: GridPos | null;
  investigateTimer: number;
  adaptationLabel: string;
  playerPrismClicks: number;
  playerStealthMoves: number;
  sweepRange: number;
}

export interface SentinelState {
  id: string;
  x: number;
  y: number;
  dir: Dir;
  patrol: GridPos[];
  patrolIndex: number;
  belief: SentinelBelief;
  visionTiles: GridPos[];
  predictedNext: GridPos;
}

export interface ChamberConfig {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  introLine: string;
  width: number;
  height: number;
  tiles: TileKind[][];
  playerStart: GridPos;
  gatePos: GridPos;
  entities: BoardEntity[];
  sentinel?: {
    id: string;
    start: GridPos;
    dir: Dir;
    patrol: GridPos[];
    baseSweepRange?: number;
  };
  parTurns: number;
}

export interface LyraAdvice {
  message: string;
  highlightPos: GridPos | null;
  kind: "info" | "hint" | "warning" | "success";
}

export interface ChamberStats {
  chamberId: number;
  turns: number;
  decoysUsed: number;
  hitsTaken: number;
  adaptationPeak: number;
}

export interface GameState {
  chamberIndex: number;
  chamber: ChamberConfig;
  player: GridPos;
  playerDir: Dir;
  shield: number; // 2 = full, 1 = damaged, 0 = reset
  turns: number;
  decoysUsed: number;
  decoyCooldown: number;
  lastDecoyPos: GridPos | null;
  entities: BoardEntity[];
  beams: BeamSegment[];
  sentinel: SentinelState | null;
  gateOpen: boolean;
  bloomedTiles: string[]; // "x,y"
  lyra: LyraAdvice;
  status: "playing" | "chamber_clear" | "caught" | "chapter_complete";
  history: ChamberStats[];
  totalTurns: number;
  totalHits: number;
  maxAdaptation: number;
  startedAtMs: number;
  completedAtMs: number | null;
}
