import { describe, expect, it } from "vitest";
import { CHAMBERS } from "./chambers";
import {
  advanceToNextChamber,
  computeBeams,
  computeLyraAdvice,
  createInitialGameState,
  emitAcousticDecoy,
  manhattan,
  movePlayer,
  reflectPrism,
  rotatePrism
} from "./engine";
import type { Dir } from "./types";

describe("Solstice Archive: Chapter Zero — Game Engine", () => {
  it("reflects beams accurately off both '/' and '\\' prism orientations", () => {
    expect(reflectPrism(1, 0)).toBe(0); // E -> N on '/'
    expect(reflectPrism(0, 0)).toBe(1); // N -> E on '/'
    expect(reflectPrism(1, 1)).toBe(2); // E -> S on '\'
    expect(reflectPrism(3, 1)).toBe(0); // W -> N on '\'
  });

  it("verifies all 3 chambers have valid, solvable prism solutions and continuous patrols", () => {
    for (let idx = 0; idx < CHAMBERS.length; idx++) {
      const state = createInitialGameState(idx);
      expect(state.gateOpen).toBe(false);

      // Verify sentinel patrol steps are continuous (manhattan <= 1)
      if (state.sentinel) {
        const patrol = state.sentinel.patrol;
        for (let i = 0; i < patrol.length; i++) {
          const a = patrol[i];
          const b = patrol[(i + 1) % patrol.length];
          expect(manhattan(a, b)).toBeLessThanOrEqual(1);
        }
      }

      // Brute-force verify there exists a prism orientation powering ALL monoliths
      const prisms = state.entities.filter((e) => e.kind === "prism");
      const totalMonoliths = state.entities.filter((e) => e.kind === "monolith").length;
      expect(totalMonoliths).toBeGreaterThan(0);

      let solved = false;
      for (let mask = 0; mask < (1 << prisms.length); mask++) {
        const candidate = state.entities.map((e) => {
          const pIdx = prisms.findIndex((p) => p.id === e.id);
          if (pIdx === -1) return e;
          return { ...e, dir: ((mask >> pIdx) & 1) as Dir };
        });
        const { poweredMonolithIds } = computeBeams(state.chamber, candidate);
        if (poweredMonolithIds.size === totalMonoliths) {
          solved = true;
          break;
        }
      }
      expect(solved).toBe(true);
    }
  });

  it("solves Chamber 1 via movement + prism rotation and opens the Archive Gate", () => {
    const state = createInitialGameState(0);
    // Player starts at (1,4). Move to (3,4) adjacent to p1(4,4)
    expect(movePlayer(state, 2, 4).moved).toBe(true);
    expect(movePlayer(state, 3, 4).moved).toBe(true);
    expect(rotatePrism(state, "p1").rotatedPrismId).toBe("p1");

    // Move to (3,1) adjacent to p2(4,1)
    expect(movePlayer(state, 3, 2).moved).toBeFalsy(); // 2 steps away
    expect(movePlayer(state, 4, 3).moved).toBeFalsy(); // not adjacent
    expect(movePlayer(state, 2, 4).moved).toBe(true);
    expect(movePlayer(state, 2, 3).moved).toBe(true);
    expect(movePlayer(state, 2, 2).moved).toBe(true);
    expect(movePlayer(state, 3, 2).moved).toBe(true);
    expect(movePlayer(state, 3, 1).moved).toBe(true);

    const res = rotatePrism(state, "p2");
    expect(res.gateJustOpened).toBe(true);
    expect(state.gateOpen).toBe(true);
    expect(state.bloomedTiles.length).toBeGreaterThan(0);

    // Walk to gate at (6,2)
    expect(movePlayer(state, 3, 2).moved).toBe(true);
    expect(movePlayer(state, 4, 2).moved).toBe(true);
    expect(movePlayer(state, 5, 2).moved).toBe(true);
    const clear = movePlayer(state, 6, 2);
    expect(clear.chamberCleared).toBe(true);
    expect(state.status).toBe("chamber_clear");

    const next = advanceToNextChamber(state);
    expect(next.chamberIndex).toBe(1);
    expect(next.sentinel).not.toBeNull();
  });

  it("adapts Sentinel AI belief state and habituates to repeated acoustic decoys", () => {
    const state = createInitialGameState(1);
    expect(state.sentinel).not.toBeNull();
    const baseRange = state.sentinel!.belief.sweepRange;

    const d1 = emitAcousticDecoy(state);
    expect(d1.decoyEmitted).toBe(true);
    expect(state.sentinel!.belief.decoyHabituation).toBe(1);
    expect(state.sentinel!.belief.mode).toBe("investigate");

    // Advance cooldown
    state.decoyCooldown = 0;
    emitAcousticDecoy(state);
    expect(state.sentinel!.belief.decoyHabituation).toBe(2);
    // On next step, sentinel adapts by expanding sweep range
    movePlayer(state, 1, 6);
    expect(state.sentinel!.belief.sweepRange).toBeGreaterThan(baseRange);
    expect(state.sentinel!.belief.adaptationLabel).toContain("ADAPTED");
  });

  it("provides exact LYRA-AI tactical prism hints via symbolic solver", () => {
    const state = createInitialGameState(2); // Chamber 3 with splitter + 2 monoliths
    const advice = computeLyraAdvice(state);
    expect(advice.kind).toBe("hint");
    expect(advice.highlightPos).not.toBeNull();
    expect(advice.message).toContain("LYRA-AI");
  });
});
