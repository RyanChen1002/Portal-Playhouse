// Display projection only. The shared client owns protocol and authoritative state.
import { insideFurniture } from "./games/rules.js";
export async function leaveLiveRoom(connection) {
  return connection.state === "connected"
    ? connection.leaveRoom()
    : connection.leaveWorld();
}
export function portalView(snapshot, previous = null, reset = false) {
  const room = snapshot.room,
    round = room.session;
  const players = room.players
    .slice(0, 2)
    .map((p) => ({
      id: p.id,
      name: p.displayName,
      avatarId: p.avatarId,
      x: p.position?.x ?? 0,
      z: p.position?.z ?? 6,
      held: null,
      visible: !!p.position,
      connected: p.connected,
    }));
  while (players.length < 2)
    players.push({ x: 0, z: 6, held: null, visible: false });
  const active = Math.max(
    0,
    players.findIndex((p) => p.id === snapshot.self.playerId),
  );
  const prior = previous?.players.find((p) => p.id === snapshot.self.playerId);
  const roomId = snapshot.self.roomId ?? "portal";
  const sofa = round?.sofa;
  const followingSofa = sofa?.status === "carried" && sofa.leaderId !== snapshot.self.playerId;
  if (!reset && !followingSofa && !round?.winHeldAt && prior &&
      previous.id === roomId && previous.sessionId === round?.sessionId) {
    players[active].x = prior.x;
    players[active].z = prior.z;
  }
  const workshop = snapshot.self.roomId === "workshop";
  if (workshop) players.forEach((player, index) => {
    const cable = round?.held?.[index];
    player.held = cable == null ? null : "cable-" + cable;
  });
  for (const player of players) {
    const state = round?.players?.find(entry => entry.id === player.id);
    if (roomId === "cafe") {
      player.held = state?.held && (state.held.startsWith("raw-") ? state.held : "ready-" + state.held);
    } else if (roomId === "rescue") {
      player.held = state?.held == null ? null : "item-" + state.held;
    } else if (roomId === "train") {
      player.held = state?.rail ? "track" : null;
      player.railOrientation = state?.rail;
    }
  }
  return {
    id: roomId,
    feedback: round?.feedback ?? "",
    winHeldAt: round?.winHeldAt ?? null,
    followingSofa,
    ...(roomId === "cafe" && {
      score: round?.completedOrders ?? 0,
      orders: round?.orders ?? ["salad", "soup", "salad", "soup"],
      preparation: round?.preparation,
      requiredOrderPlayerId: round?.requiredOrderPlayerId,
    }),
    ...(roomId === "rescue" && {
      items: round?.itemsPlaced ?? Array(4).fill(false),
      carrySofa: sofa?.status === "carried",
      sofaDone: sofa?.status === "placed",
      sofaLeaderId: sofa?.leaderId,
      rotation: sofa?.vertical ? 1 : 0,
    }),
    ...(roomId === "train" && {
      rails: round?.railsPlaced ?? Array(6).fill(false),
      trainStep: round?.trainStep ?? 0,
    }),
    ...(workshop && {
      gears: round?.gears ?? [0, 0, 0],
      sockets: round?.sockets ?? [false, false, false],
      config: { gears: round?.gearTargets ?? [1, 2, 3], sockets: round?.socketCables ?? [0, 1, 2] },
    }),
    sessionId: round?.sessionId,
    players,
    active,
    status: round ? "playing" : "waiting",
    elapsed: round
      ? Math.max(
          0,
          (Date.parse(round.winHeldAt ?? round.serverTime) - Date.parse(round.startedAt)) / 1000,
        )
      : 0,
    limit: round?.durationSeconds ?? 180,
    latched: round?.latched ?? false,
    crystals: round?.crystals ?? [false, false],
    authoritativeBridgeOpen: round?.bridgeOpen ?? false,
  };
}
// Online prediction for the open-floor games (Portal, Train, Workshop); only Portal has the bridge gap.
export function advancePortal(p, dx, dz, dt, bridge, gameId = "portal", speed = 4) {
  const freeArena = gameId !== "portal";
  const next = { ...p },
    length = Math.hypot(dx, dz);
  if (!length) return next;
  for (const [axis, delta] of [
    ["x", dx],
    ["z", dz],
  ]) {
    const candidate = {
      ...next,
      [axis]:
        next[axis] + (delta / length) * speed * Math.min(0.1, Math.max(0, dt)),
    };
    if (Math.abs(candidate.x) > 9.6 || Math.abs(candidate.z) > 7.7) continue;
    if (
      !freeArena && Math.abs(candidate.z) < 1.25 &&
      (!bridge || Math.abs(candidate.x) > 1.2)
    )
      continue;
    if (insideFurniture(gameId, candidate)) continue;
    next[axis] = candidate[axis];
  }
  return next;
}
export function resultText(result) {
  if (!result) return "";
  const outcome =
    result.outcome === "win"
      ? "You made it together."
      : result.outcome === "loss"
        ? "Time ran out. Try again together."
        : ({
            disconnected: "Round cancelled because a teammate disconnected.",
            left: "Round cancelled because a player left.",
            error: "Round cancelled because the game server encountered an error.",
          }[result.reason ?? result.cancelReason] ?? "Round cancelled.");
  return (
    outcome +
    " " +
    ({
      pending: "Saving is pending.",
      saved: "Result saved.",
      failed: "Result not saved yet.",
    }[result.persistenceStatus] ?? "Save status unavailable.")
  );
}

export function historyRow(result, selfId = null) {
  const game =
    result.gameType === "portal-partners"
      ? "Portal Partners"
      : result.gameType === "power-up-workshop" ? "Power-Up Workshop"
      : ({ "playhouse-cafe": "Playhouse Cafe", "room-rescue": "Room Rescue", "tiny-train-team": "Tiny Train Team" }[result.gameType] ?? String(result.gameType || "Unknown game"));
  const outcome = {
    win: "Win",
    loss: "Loss",
    cancelled: "Cancelled",
  }[result.outcome] ?? "Unknown";
  const teammate = result.players?.find(
    (player) => player.displayName && (!selfId || player.id !== selfId),
  )?.displayName;
  return {
    game,
    result: outcome,
    playedWith: teammate || "Teammate unavailable",
    score: outcome === "Cancelled" ? "No score" : String(result.score ?? "No score"),
    dateTime: result.completedAt || "Date unavailable",
    persistenceStatus:
      ({
        pending: "Pending",
        saved: "Saved",
        failed: "Failed",
      }[result.persistenceStatus] ?? "Unknown"),
  };
}

export function readyLabel(player, roundStarted) {
  if (roundStarted) return "Round started";
  if (!player) return "Waiting for account";
  return player.ready ? "You are ready" : "Ready";
}

export function enterShortcutAction({
  introOpen = false,
  waiting = false,
  ready = false,
  menuOpen = false,
  resultOpen = false,
}) {
  if (menuOpen || resultOpen) return null;
  if (introOpen) return "dismiss-intro";
  return waiting && !ready ? "ready" : null;
}

export function roomOccupancyLabel(roomId, room) {
  if (roomId !== "portal" && !(roomId === "workshop" && room)) return "Local practice";
  if (!room) return "Waiting · 0/2";
  const status = room.status === "playing" ? "Playing" : "Waiting";
  return `${status} · ${room.players?.length || 0}/2`;
}

export function bridgeStatusLabel(round) {
  if (!round) return "Bridge closed";
  if (round.latched) return "Bridge open and latched";
  return round.bridgeOpen ? "Bridge open" : "Bridge closed";
}

export function formatHistoryDate(iso, timeZone) {
  if (!iso) return "Date unavailable";
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return "Date unavailable";
  const options = timeZone ? { timeZone } : undefined;
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", ...options }).format(date);
  const month = new Intl.DateTimeFormat("en-US", { month: "2-digit", ...options }).format(date);
  const day = new Intl.DateTimeFormat("en-US", { day: "2-digit", ...options }).format(date);
  return `${month}/${day}/${year}`;
}

/** Shows short-lived text in `el`, hiding it after `duration` ms; a newer message replaces the old one and restarts the timer. */
export function timedMessage(el, duration, timers = globalThis) {
  let timer = null;
  const clear = () => {
    timers.clearTimeout(timer);
    timer = null;
    el.textContent = "";
    el.hidden = true;
  };
  return {
    show(text) {
      timers.clearTimeout(timer);
      el.textContent = text;
      el.hidden = false;
      timer = timers.setTimeout(clear, duration);
    },
    clear,
  };
}
