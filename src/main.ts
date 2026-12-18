import { loadAssetLibrary } from "./assets/manifest";
import { SoundEngine } from "./audio/sound";
import { CHAMBERS } from "./game/chambers";
import {
  advanceToNextChamber,
  canRotatePrism,
  computeLyraAdvice,
  createInitialGameState,
  emitAcousticDecoy,
  movePlayer,
  restartCurrentChamber,
  rotatePrism
} from "./game/engine";
import type { GameState } from "./game/types";
import { GameScene } from "./render/scene";

const sound = new SoundEngine();

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const hudTop = el("hud-top");
const hudBottom = el("hud-bottom");
const hudChamberCode = el("hud-chamber-code");
const hudChamberTitle = el("hud-chamber-title");
const hudMonoliths = el("hud-monoliths");
const hudTurns = el("hud-turns");
const hudShield = el("hud-shield");
const hudAiPill = el("hud-ai-pill");
const hudAiState = el("hud-ai-state");
const lyraCard = el("lyra-card");
const lyraText = el("lyra-text");
const btnMute = el<HTMLButtonElement>("btn-mute");
const btnRestart = el<HTMLButtonElement>("btn-restart");
const btnPause = el<HTMLButtonElement>("btn-pause");
const btnLyra = el<HTMLButtonElement>("btn-lyra");
const btnDecoy = el<HTMLButtonElement>("btn-decoy");
const btnOrbit = el<HTMLButtonElement>("btn-orbit");

const overlayTitle = el("overlay-title");
const overlayBanner = el("overlay-banner");
const bannerEyebrow = el("banner-eyebrow");
const bannerTitle = el("banner-title");
const bannerBody = el("banner-body");
const btnBannerAction = el<HTMLButtonElement>("btn-banner-action");

const overlayPause = el("overlay-pause");
const chamberSelectList = el("chamber-select-list");
const btnResume = el<HTMLButtonElement>("btn-resume");
const btnPauseRestart = el<HTMLButtonElement>("btn-pause-restart");

const overlayFinale = el("overlay-finale");
const finaleStats = el("finale-stats");
const btnReplay = el<HTMLButtonElement>("btn-replay");
const btnFinaleChambers = el<HTMLButtonElement>("btn-finale-chambers");
const assetModeBadge = el("asset-mode-badge");

let state: GameState = createInitialGameState(0);
let scene: GameScene;
let started = false;
let paused = false;

function refreshHud(): void {
  hudChamberCode.textContent = `${state.chamber.code} / 0${CHAMBERS.length}`;
  hudChamberTitle.textContent = state.chamber.title;

  const monoliths = state.entities.filter((e) => e.kind === "monolith");
  const lit = monoliths.filter((m) => m.powered).length;
  hudMonoliths.textContent = `${lit} / ${monoliths.length}`;
  hudTurns.textContent = String(state.turns);
  hudShield.textContent = state.shield === 2 ? "■■" : state.shield === 1 ? "■□" : "□□";
  hudShield.style.color = state.shield === 2 ? "#3bf0d8" : state.shield === 1 ? "#ffc857" : "#ff5a5f";

  if (state.sentinel) {
    hudAiPill.classList.remove("hidden");
    hudAiState.textContent = state.sentinel.belief.adaptationLabel;
    hudAiState.style.color =
      state.sentinel.belief.mode === "investigate"
        ? "#ff5a5f"
        : state.sentinel.belief.decoyHabituation >= 2
          ? "#ffc857"
          : "#3bf0d8";
    btnDecoy.disabled = state.decoyCooldown > 0 || state.status !== "playing";
    btnDecoy.querySelector("span")!.textContent =
      state.decoyCooldown > 0 ? `◎ Cooldown (${state.decoyCooldown})` : "◎ Decoy Pulse";
  } else {
    hudAiPill.classList.add("hidden");
    btnDecoy.disabled = true;
    btnDecoy.querySelector("span")!.textContent = "◎ Decoy (No Sentinel)";
  }

  lyraText.textContent = state.lyra.message;
  lyraCard.classList.remove("warning", "success");
  if (state.lyra.kind === "warning") lyraCard.classList.add("warning");
  if (state.lyra.kind === "success") lyraCard.classList.add("success");
}

function handleActionOutcome(res: ReturnType<typeof movePlayer>): void {
  if (res.moved) sound.playMove();
  if (res.rotatedPrismId) sound.playPrismRotate();
  if (res.decoyEmitted && state.lastDecoyPos) {
    sound.playDecoy();
    scene.triggerDecoyEffect(state.lastDecoyPos);
  }
  if (res.newlyPowered && res.newlyPowered > 0) sound.playBloom();
  if (res.gateJustOpened) sound.playGateOpen();
  if (res.hitPlayer) sound.playAlert();

  scene.syncState(state);
  refreshHud();

  if (state.status === "caught") {
    bannerEyebrow.textContent = "ARCHIVIST INTERCEPT";
    bannerTitle.textContent = "Hull Integrity Depleted";
    bannerBody.textContent =
      "The Archivist Sentinel locked onto AURA-0's signature. Use pillars to break line of sight or lure it away with Acoustic Decoys.";
    btnBannerAction.textContent = "Retry Chamber";
    overlayBanner.classList.remove("hidden");
  } else if (state.status === "chamber_clear") {
    bannerEyebrow.textContent = `${state.chamber.code} RESTORED`;
    bannerTitle.textContent = state.chamber.title;
    bannerBody.textContent = `Completed in ${state.turns} turns. The Archive Gate leads deeper into the Solstice Vault.`;
    btnBannerAction.textContent = `Enter ${CHAMBERS[state.chamberIndex + 1].code}`;
    overlayBanner.classList.remove("hidden");
  } else if (state.status === "chapter_complete") {
    sound.playVictory();
    showFinale();
  }
}

function showFinale(): void {
  const elapsedSec = Math.max(
    1,
    Math.round(((state.completedAtMs ?? Date.now()) - state.startedAtMs) / 1000)
  );
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, "0");
  const stealthRank = state.totalHits === 0 ? "GHOST" : state.totalHits <= 2 ? "ADEPT" : "SURVIVOR";

  finaleStats.innerHTML = `
    <div class="sum-box"><div class="sum-num">${state.totalTurns}</div><div class="sum-lbl">TOTAL TURNS</div></div>
    <div class="sum-box"><div class="sum-num">${mins}:${secs}</div><div class="sum-lbl">CLEAR TIME</div></div>
    <div class="sum-box"><div class="sum-num">${stealthRank}</div><div class="sum-lbl">STEALTH RATING</div></div>
  `;
  overlayFinale.classList.remove("hidden");
}

function loadChamber(index: number, keepProgress = false): void {
  state = keepProgress ? advanceToNextChamber(state) : createInitialGameState(index);
  overlayBanner.classList.add("hidden");
  overlayPause.classList.add("hidden");
  overlayFinale.classList.add("hidden");
  paused = false;
  scene.buildChamber(state);
  refreshHud();
}

function buildChamberSelectButtons(): void {
  chamberSelectList.innerHTML = "";
  CHAMBERS.forEach((ch, idx) => {
    const b = document.createElement("button");
    b.innerHTML = `<strong>${ch.code} — ${ch.title}</strong><span>${ch.subtitle}</span>`;
    b.addEventListener("click", () => {
      started = true;
      overlayTitle.classList.add("hidden");
      hudTop.classList.remove("hidden");
      hudBottom.classList.remove("hidden");
      loadChamber(idx, false);
    });
    chamberSelectList.appendChild(b);
  });
}

async function init(): Promise<void> {
  const lib = await loadAssetLibrary();
  assetModeBadge.textContent =
    lib.loadedTripoIds.length > 0
      ? `Tripo 3D Models Active (${lib.loadedTripoIds.length}/9)`
      : "3D Pipeline: Stylized Procedural + Tripo GLB Ready";

  scene = new GameScene(el("canvas-root"), lib, {
    onTileClick: (x, y) => {
      if (!started || paused || state.status !== "playing") return;
      sound.unlock();
      handleActionOutcome(movePlayer(state, x, y));
    },
    onPrismClick: (prismId) => {
      if (!started || paused || state.status !== "playing") return;
      sound.unlock();
      if (canRotatePrism(state, prismId)) {
        handleActionOutcome(rotatePrism(state, prismId));
      } else {
        state.lyra = {
          message: "LYRA-AI: Move adjacent to that bronze prism first before rotating its mirror.",
          highlightPos: null,
          kind: "info"
        };
        refreshHud();
      }
    }
  });

  scene.buildChamber(state);
  buildChamberSelectButtons();
  refreshHud();

  el("btn-start").addEventListener("click", () => {
    sound.unlock();
    started = true;
    overlayTitle.classList.add("hidden");
    hudTop.classList.remove("hidden");
    hudBottom.classList.remove("hidden");
    refreshHud();
  });

  btnMute.addEventListener("click", () => {
    const muted = sound.toggleMute();
    btnMute.textContent = muted ? "🔇" : "🔊";
  });

  btnRestart.addEventListener("click", () => {
    state = restartCurrentChamber(state);
    overlayBanner.classList.add("hidden");
    scene.buildChamber(state);
    refreshHud();
  });

  btnPause.addEventListener("click", () => {
    paused = !paused;
    overlayPause.classList.toggle("hidden", !paused);
  });

  btnResume.addEventListener("click", () => {
    paused = false;
    overlayPause.classList.add("hidden");
  });

  btnPauseRestart.addEventListener("click", () => {
    paused = false;
    overlayPause.classList.add("hidden");
    state = restartCurrentChamber(state);
    scene.buildChamber(state);
    refreshHud();
  });

  btnLyra.addEventListener("click", () => {
    if (!started || paused || state.status !== "playing") return;
    sound.unlock();
    state.lyra = computeLyraAdvice(state);
    scene.syncState(state);
    refreshHud();
  });

  btnDecoy.addEventListener("click", () => {
    if (!started || paused || state.status !== "playing") return;
    sound.unlock();
    handleActionOutcome(emitAcousticDecoy(state));
  });

  btnOrbit.addEventListener("click", () => {
    scene.rotateCamera(Math.PI / 4);
  });

  btnBannerAction.addEventListener("click", () => {
    if (state.status === "caught") {
      state = restartCurrentChamber(state);
      overlayBanner.classList.add("hidden");
      scene.buildChamber(state);
      refreshHud();
    } else if (state.status === "chamber_clear") {
      loadChamber(state.chamberIndex + 1, true);
    }
  });

  btnReplay.addEventListener("click", () => {
    loadChamber(0, false);
  });

  btnFinaleChambers.addEventListener("click", () => {
    overlayFinale.classList.add("hidden");
    paused = true;
    overlayPause.classList.remove("hidden");
  });

  window.addEventListener("keydown", (e) => {
    if (!started) {
      if (e.key === "Enter" || e.key === " ") {
        el("btn-start").click();
      }
      return;
    }
    if (e.key === "Escape" || e.key.toLowerCase() === "p") {
      btnPause.click();
      return;
    }
    if (paused) return;
    if (state.status !== "playing") {
      if (e.key === "Enter" && !overlayBanner.classList.contains("hidden")) {
        btnBannerAction.click();
      }
      return;
    }

    const key = e.key.toLowerCase();
    if (key === "w" || e.key === "ArrowUp") {
      handleActionOutcome(movePlayer(state, state.player.x, state.player.y - 1));
    } else if (key === "s" || e.key === "ArrowDown") {
      handleActionOutcome(movePlayer(state, state.player.x, state.player.y + 1));
    } else if (key === "a" || e.key === "ArrowLeft") {
      handleActionOutcome(movePlayer(state, state.player.x - 1, state.player.y));
    } else if (key === "d" || e.key === "ArrowRight") {
      handleActionOutcome(movePlayer(state, state.player.x + 1, state.player.y));
    } else if (key === "r") {
      const adj = state.entities.find((ent) => ent.kind === "prism" && canRotatePrism(state, ent.id));
      if (adj) handleActionOutcome(rotatePrism(state, adj.id));
    } else if (e.key === " ") {
      e.preventDefault();
      handleActionOutcome(emitAcousticDecoy(state));
    } else if (key === "h") {
      btnLyra.click();
    } else if (key === "q") {
      scene.rotateCamera(-Math.PI / 6);
    } else if (key === "e") {
      scene.rotateCamera(Math.PI / 6);
    } else if (e.key === "Backspace") {
      btnRestart.click();
    }
  });
}

void init();
