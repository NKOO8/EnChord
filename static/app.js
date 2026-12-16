const notes = [
  ["C4", "C", "white"], ["C#4", "C♯", "black"], ["D4", "D", "white"],
  ["D#4", "D♯", "black"], ["E4", "E", "white"], ["F4", "F", "white"],
  ["F#4", "F♯", "black"], ["G4", "G", "white"], ["G#4", "G♯", "black"],
  ["A4", "A", "white"], ["A#4", "A♯", "black"], ["B4", "B", "white"],
  ["C5", "C", "white"]
];

const pitchClass = {
  C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6,
  G: 7, "G#": 8, A: 9, "A#": 10, B: 11
};

const pitchName = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

const chordPatterns = [
  { name: "Major", intervals: [0, 4, 7], family: "major", colors: ["#ff9b87", "#fbd18f", "#9dcfbb", "#b8b8ff"] },
  { name: "Minor", intervals: [0, 3, 7], family: "minor", colors: ["#82b8cf", "#a9badb", "#c6a6cb", "#9ed4c5"] },
  { name: "Diminished", intervals: [0, 3, 6], family: "diminished", colors: ["#8e92a8", "#b0a8bb", "#a9b0a1", "#c0a99a"] },
  { name: "Suspended 2", intervals: [0, 2, 7], family: "suspended", colors: ["#86c9a2", "#b7d992", "#e8c66d", "#80c9c5"] },
  { name: "Suspended 4", intervals: [0, 5, 7], family: "suspended", colors: ["#77bcb8", "#d1cb72", "#ecaa78", "#a5b6cb"] },
  { name: "Augmented", intervals: [0, 4, 8], family: "augmented", colors: ["#ff7777", "#ffb15e", "#df77e4", "#7ba4ff"] },
  { name: "Major 7", intervals: [0, 4, 7, 11], family: "major7", colors: ["#ffcf70", "#ff9ea7", "#99cfaa", "#91b8ff"] },
  { name: "Minor 7", intervals: [0, 3, 7, 10], family: "minor7", colors: ["#6bc7c0", "#8da8d8", "#b7a2d7", "#df9cb5"] },
  { name: "Dominant 7", intervals: [0, 4, 7, 10], family: "dominant7", colors: ["#ff8a70", "#ffc857", "#55bda8", "#af8ed8"] },
  { name: "Diminished 7", intervals: [0, 3, 6, 9], family: "diminished7", colors: ["#7e84a1", "#a48fa8", "#72918f", "#b68e78"] },
  { name: "Major 6", intervals: [0, 4, 7, 9], family: "major6", colors: ["#ffaf70", "#efc84a", "#84cda2", "#77b9dc"] },
  { name: "Minor 6", intervals: [0, 3, 7, 9], family: "minor6", colors: ["#72bac0", "#99aa82", "#c99aae", "#849ad1"] }
];

const hintChordOrder = [
  [7, "Major"], [9, "Minor"], [5, "Major"], [2, "Minor"],
  [4, "Minor"], [2, "Major"], [0, "Minor"], [7, "Minor"],
  [5, "Minor"], [4, "Major"], [9, "Major"], [11, "Minor"]
];

const chordNotation = {
  "Major": "", "Minor": "m", "Diminished": "°", "Suspended 2": "sus2",
  "Suspended 4": "sus4", "Augmented": "+", "Major 7": "maj7", "Minor 7": "m7",
  "Dominant 7": "7", "Diminished 7": "°7", "Major 6": "6", "Minor 6": "m6"
};

const intervalLabels = {
  0: "root", 2: "2nd", 3: "minor 3rd", 4: "major 3rd", 5: "4th",
  6: "diminished 5th", 7: "5th", 8: "augmented 5th", 9: "6th",
  10: "minor 7th", 11: "major 7th"
};

const piano = document.querySelector("#piano");
const canvas = document.querySelector(".canvas");
const chordName = document.querySelector("#chordName");
const statusLabel = document.querySelector("#statusLabel");
const chordHint = document.querySelector("#chordHint");
const countElement = document.querySelector(".achievement-count");
const achievementList = document.querySelector("#achievementList");
const achievements = document.querySelector("#achievements");

let selected = new Set();
let synth = null;
let jingleSynth = null;
let discoveries = new Map();
const tutorialMarkers = document.querySelector(".tutorial-markers");
let firstTutorialComplete = sessionStorage.getItem("enchord-tutorial-complete") === "true";
const storedDiscoveries = JSON.parse(sessionStorage.getItem("enchord-discoveries") || "[]");
for (const entry of storedDiscoveries) {
  if (Array.isArray(entry)) discoveries.set(entry[0], entry[1]);
  else if (typeof entry === "string") discoveries.set(entry, null);
}
let lastAutoPlayed = "";
let chordFadeTimer = null;
const hintProgress = JSON.parse(sessionStorage.getItem("enchord-hint-progress") || "{}");
let hintTarget = null;
let hintTimer = null;
let hintStageTimer = null;
let lastSuccessAt = 0;
let lastObservedChord = null;
let consecutiveSuccesses = Math.max(0, Number(hintProgress.streak) || 0);
let frustrationScore = Math.max(0, Number(hintProgress.frustration) || 0);
let earlyFailures = Math.max(0, Number(hintProgress.earlyFailures) || 0);
let earlyChordSamples = Array.isArray(hintProgress.earlyChordSamples) ? hintProgress.earlyChordSamples : [];
let hintPending = false;
let lastMeaningfulActivityAt = Date.now();
let lastPianoPointerSignalAt = 0;
let lastFailedCombination = "";
const noteToggleHistory = new Map();
const noteToggleLastSignal = new Map();
let noteFidgetStressAt = 0;
let cursorStressAt = 0;

function notePitchClass(note) {
  return pitchClass[note.replace(/[0-9]/g, "")];
}

for (const [note, label, type] of notes) {
  const key = document.createElement("button");
  key.type = "button";
  key.className = `key ${type}`;
  key.dataset.note = note;
  key.setAttribute("aria-label", `Play ${label}`);
  key.setAttribute("aria-pressed", "false");
  key.innerHTML = "";
  key.addEventListener("click", () => toggleNote(note, key));
  piano.appendChild(key);
}

// Only retain a coarse, local interaction timestamp; never record cursor paths or positions.
piano.addEventListener("pointermove", () => {
  const now = Date.now();
  if (now - lastPianoPointerSignalAt < 1500) return;
  lastPianoPointerSignalAt = now;
  lastMeaningfulActivityAt = now;
});

async function ensureSynth() {
  if (!window.Tone) return null;
  await Tone.start();
  if (!synth) {
    synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "custom", partials: [1, 0.16, 0.06, 0.025] },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.28, release: 1.2 }
    }).toDestination();
    synth.volume.value = -8;
  }
  return synth;
}

async function toggleNote(note, key) {
  const wasUnresolvedChord = !detectChord() && selected.size >= 3;
  const wasRemoving = selected.has(note);
  if (selected.has(note)) {
    selected.delete(note);
  } else {
    if (selected.size >= 4) {
      lastMeaningfulActivityAt = Date.now();
      recordUnsuccessfulAttempt();
      return;
    }
    selected.add(note);
  }
  lastMeaningfulActivityAt = Date.now();
  recordRepeatedNoteToggle(note);

  key.classList.toggle("active", selected.has(note));
  key.setAttribute("aria-pressed", selected.has(note) ? "true" : "false");

  updateInterface();

  const audio = await ensureSynth();
  const detectedAfterClick = detectChord();
  if (detectedAfterClick) {
    const signature = `${pitchName[detectedAfterClick.root]} ${detectedAfterClick.pattern.name}`;
    if (signature !== lastAutoPlayed) {
      lastAutoPlayed = signature;
      if (audio) audio.triggerAttackRelease([...selected], "2n");
    }
  } else {
    lastAutoPlayed = "";
    if (audio && selected.has(note)) audio.triggerAttackRelease(note, "8n");
    if (selected.size >= 4 || (wasUnresolvedChord && wasRemoving)) recordUnsuccessfulAttempt();
  }
  if (!selected.size && hintPending) revealNextHint();
}

function recordRepeatedNoteToggle(note) {
  const now = Date.now();
  const recent = (noteToggleHistory.get(note) || []).filter(time => now - time <= 8000);
  recent.push(now);
  noteToggleHistory.set(note, recent);

  // Count repeated same-key toggles as a mild frustration cue, but rate-limit it per key.
  const lastSignal = noteToggleLastSignal.get(note) || 0;
  if (recent.length < 3 || now - lastSignal < 2500) return;
  noteToggleLastSignal.set(note, now);
  frustrationScore = Math.min(frustrationScore + 1, 8);
  noteFidgetStressAt = now;
  persistHintProgress();
  accelerateSupportHint();
}

function detectChord() {
  if (selected.size === 0) return null;

  const activePitchClasses = [...new Set([...selected].map(notePitchClass))];
  for (const rootClass of activePitchClasses) {
    const intervals = activePitchClasses
      .map(pc => (pc - rootClass + 12) % 12)
      .sort((a, b) => a - b);

    for (const pattern of chordPatterns) {
      const patternSet = [...pattern.intervals].sort((a, b) => a - b);
      if (intervals.join("-") === patternSet.join("-")) {
        return { root: rootClass, pattern };
      }
    }
  }
  return null;
}

function updateInterface() {
  canvas.className = "canvas";
  if (selected.size) canvas.classList.add(`active-${selected.size}`);

  const detected = detectChord();
  scheduleChordKeyFade(detected);
  if (!selected.size) {
    statusLabel.textContent = "";
    chordName.textContent = "Try a chord.";
    chordHint.textContent = "";
    applyPalette(["#d8d8d2", "#e4e4de", "#cbcdd0", "#e9e8e2"]);
  } else if (detected) {
    const discovery = `${pitchName[detected.root]} ${detected.pattern.name}`;
    statusLabel.textContent = detected.pattern.family;
    chordName.textContent = discovery;
    chordHint.textContent = "";
    applyPalette(moodPalettes[detected.pattern.family] || detected.pattern.colors, detected.pattern.family, detected.root);
    canvas.classList.add("chord");
    addDiscovery(discovery, pitchName[detected.root], detected);
  } else {
    statusLabel.textContent = `${selected.size} note${selected.size === 1 ? "" : "s"} selected`;
    if (selected.size === 4) {
      statusLabel.textContent = `maximum note${selected.size === 1 ? "" : "s"} selected`;}
    chordName.textContent = selected.size === 1 ? pitchName[notePitchClass([...selected][0])] : "Finish the chord.";
    chordHint.textContent = "";
    canvas.classList.add(`unresolved-${selected.size}`);
    applyUnresolvedGrey(selected.size);
  }

  updateChordTutorial(detected);
  trackSuccessfulChord(detected);
  updateActiveKeyFill(detected);
  renderAchievements();
}

function scheduleChordKeyFade(detected) {
  if (chordFadeTimer) window.clearTimeout(chordFadeTimer);
  chordFadeTimer = null;
  document.querySelectorAll(".key.settled").forEach(key => key.classList.remove("settled"));
  if (!detected) return;

  const expectedNotes = [...selected].sort();
  const signature = chordSignature(detected);
  chordFadeTimer = window.setTimeout(() => {
    chordFadeTimer = null;
    const currentChord = detectChord();
    const currentNotes = [...selected].sort();
    if (!currentChord || chordSignature(currentChord) !== signature) return;
    if (currentNotes.length !== expectedNotes.length || currentNotes.some((note, index) => note !== expectedNotes[index])) return;
    document.querySelectorAll(".key.active").forEach(key => key.classList.add("settled"));
  }, 2000);
}

function updateChordTutorial(detected) {
  if (!tutorialMarkers || !hintTarget) return;
  chordHint.textContent = "";
  for (const marker of piano.querySelectorAll(".tutorial-marker")) {
    marker.classList.toggle("reached", selected.has(marker.dataset.tutorialNote));
  }

  if (detected && chordSignature(detected) === hintTarget.name) hideChordHint();

  if (!firstTutorialComplete && detected?.root === 0 && detected.pattern.name === "Major") {
    firstTutorialComplete = true;
    sessionStorage.setItem("enchord-tutorial-complete", "true");
    hideChordHint();
  }
}

function chordSignature(detected) {
  return `${pitchName[detected.root]} ${detected.pattern.name}`;
}

function persistHintProgress() {
  sessionStorage.setItem("enchord-hint-progress", JSON.stringify({
    streak: consecutiveSuccesses,
    frustration: frustrationScore,
    earlyFailures,
    earlyChordSamples
  }));
}

function estimateExperience() {
  if (earlyFailures >= 4) return "learning";
  if (earlyChordSamples.length < 3) return "unknown";
  const intervals = earlyChordSamples.slice(1).map((sample, index) =>
    (sample.time - earlyChordSamples[index].time) / 1000
  );
  const meanInterval = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  if (meanInterval <= 8 && earlyFailures <= 1) return "experienced";
  if (meanInterval >= 18 || earlyFailures >= 2) return "learning";
  return "steady";
}

function currentHintDelayMs() {
  const foundCount = discoveries.size;
  const baseSeconds = Math.min(5 + Math.max(0, foundCount - 1) * 2, 15);
  const frustrationAdjustment = Math.min(frustrationScore * 0.85, 3.5);
  const experienceAdjustment = estimateExperience() === "experienced" ? -3 : estimateExperience() === "learning" ? 1 : 0;
  const streakAdjustment = Math.min(Math.max(0, consecutiveSuccesses - 2) * 0.75, 3);
  const supportAdjustment = getSupportNeedScore() >= 65 ? 1 : 0;
  return Math.max(2.5, Math.min(20, baseSeconds - frustrationAdjustment - experienceAdjustment - supportAdjustment + streakAdjustment)) * 1000;
}

function getSupportNeedScore() {
  const idleSeconds = Math.max(0, (Date.now() - lastMeaningfulActivityAt) / 1000);
  const inactivitySignal = Math.min(30, idleSeconds * 1.5);
  const retrySignal = Math.min(56, frustrationScore * 22);
  const earlyStruggleSignal = earlyFailures >= 2 ? Math.min(24, (earlyFailures - 1) * 8) : 0;
  const cursorStressSignal = cursorStressAt
    ? 26 * Math.max(0, 1 - (Date.now() - cursorStressAt) / 25000)
    : 0;
  const noteFidgetSignal = noteFidgetStressAt
    ? 22 * Math.max(0, 1 - (Date.now() - noteFidgetStressAt) / 20000)
    : 0;
  const experience = estimateExperience();
  const experienceCredit = experience === "experienced" ? 22 : experience === "steady" ? 8 : 0;
  const streakCredit = Math.min(20, Math.max(0, consecutiveSuccesses - 1) * 5);
  return Math.max(0, Math.min(100, inactivitySignal + retrySignal + earlyStruggleSignal + cursorStressSignal + noteFidgetSignal - experienceCredit - streakCredit));
}

function nextUndiscoveredHint() {
  for (const [root, patternName] of hintChordOrder) {
    const name = `${pitchName[root]} ${patternName}`;
    if (!discoveries.has(name)) {
      const pattern = chordPatterns.find(item => item.name === patternName);
      if (pattern) return { name, root, pattern };
    }
  }
  for (let root = 0; root < 12; root++) {
    for (const pattern of chordPatterns) {
      const name = `${pitchName[root]} ${pattern.name}`;
      if (!discoveries.has(name)) return { name, root, pattern };
    }
  }
  return null;
}

function bestHintForCurrentSelection() {
  const selectedPitches = selectedPitchClasses();
  if (selectedPitches.size < 2) return null;

  const candidates = [];
  for (let root = 0; root < 12; root++) {
    for (const pattern of chordPatterns) {
      const name = `${pitchName[root]} ${pattern.name}`;
      if (discoveries.has(name)) continue;
      const chordPitches = new Set(pattern.intervals.map(interval => (root + interval) % 12));
      if (![...selectedPitches].every(pitch => chordPitches.has(pitch))) continue;
      const missing = pattern.intervals.filter(interval => !selectedPitches.has((root + interval) % 12));
      if (!missing.length) continue;
      const orderIndex = hintChordOrder.findIndex(([hintRoot, hintPattern]) => hintRoot === root && hintPattern === pattern.name);
      candidates.push({ target: { name, root, pattern }, missingCount: missing.length, orderIndex: orderIndex < 0 ? 999 : orderIndex });
    }
  }
  candidates.sort((a, b) => a.missingCount - b.missingCount || a.orderIndex - b.orderIndex);
  return candidates[0]?.target || null;
}

function noteNameForPitchClass(pitch) {
  return `${pitchName[pitch % 12].replace("♯", "#")}4`;
}

function noteNameForSemitone(semitone) {
  return `${pitchName[semitone % 12].replace("♯", "#")}${4 + Math.floor(semitone / 12)}`;
}

function selectedPitchClasses() {
  return new Set([...selected].map(notePitchClass));
}

function getHintCandidates(target) {
  const targetNotes = target.pattern.intervals.map(interval => noteNameForPitchClass(target.root + interval));
  const targetPitchClasses = new Set(target.pattern.intervals.map(interval => (target.root + interval) % 12));
  const selectedPitches = selectedPitchClasses();
  const selectedIsSubset = [...selectedPitches].every(pitch => targetPitchClasses.has(pitch));
  const missing = targetNotes.filter(note => !selectedPitches.has(notePitchClass(note)));
  return selectedIsSubset ? missing : targetNotes;
}

function renderChordHint(target, kind = "adaptive", revealedNotes = []) {
  if (!tutorialMarkers || !target) return;
  hintTarget = { ...target, revealedNotes: new Set(revealedNotes) };
  piano.querySelectorAll(".tutorial-marker").forEach(marker => marker.remove());
  tutorialMarkers.replaceChildren();
  tutorialMarkers.classList.remove("hidden");
  tutorialMarkers.dataset.hintKind = kind;
  chordHint.textContent = "";

  const targets = target.pattern.intervals.map(interval => noteNameForPitchClass(target.root + interval));
  const selectedPitches = selectedPitchClasses();
  const visibleNotes = targets.filter(note =>
    hintTarget.revealedNotes.has(note) || selectedPitches.has(notePitchClass(note))
  );

  for (const noteName of visibleNotes) {
    const key = piano.querySelector(`[data-note="${noteName}"]`);
    if (!key) continue;
    const marker = document.createElement("span");
    marker.className = "tutorial-marker";
    marker.dataset.tutorialNote = noteName;
    marker.setAttribute("aria-hidden", "true");
    marker.classList.toggle("reached", selected.has(noteName));
    key.appendChild(marker);
  }
}

function hideChordHint() {
  if (hintTimer) window.clearTimeout(hintTimer);
  if (hintStageTimer) window.clearTimeout(hintStageTimer);
  hintTimer = null;
  hintStageTimer = null;
  hintPending = false;
  hintTarget = null;
  piano.querySelectorAll(".tutorial-marker").forEach(marker => marker.remove());
  tutorialMarkers?.classList.add("hidden");
  chordHint.textContent = "";
}

function revealNextHint() {
  if (hintTarget || discoveries.size === 0) return;
  const target = bestHintForCurrentSelection() || nextUndiscoveredHint();
  if (!target) return;
  const candidates = getHintCandidates(target);
  const urgency = getSupportNeedScore();
  const initialRevealCount = urgency >= 70 ? Math.min(2, candidates.length) : 1;
  renderChordHint(target, "adaptive", candidates.slice(0, initialRevealCount));
  hintPending = false;
  scheduleHintStage();
}

function scheduleHintStage() {
  if (!hintTarget || hintStageTimer) return;
  const candidates = getHintCandidates(hintTarget);
  const revealed = hintTarget.revealedNotes;
  const remaining = candidates.filter(note => !revealed.has(note));
  if (!remaining.length) return;
  const urgency = getSupportNeedScore();
  const recentExploration = Date.now() - lastMeaningfulActivityAt < 2500;
  const delay = urgency >= 70 ? 1100 : urgency >= 40 ? 1900 : recentExploration ? 4300 : 3200;
  hintStageTimer = window.setTimeout(() => {
    hintStageTimer = null;
    if (!hintTarget) return;
    const nextCandidates = getHintCandidates(hintTarget);
    const nextNote = nextCandidates.find(note => !hintTarget.revealedNotes.has(note));
    if (!nextNote) return;
    const revealedNotes = [...hintTarget.revealedNotes, nextNote];
    // Keep the completion self-earned: reveal note locations only; never toggle a key for the player.
    renderChordHint(hintTarget, "adaptive", revealedNotes);
    if (getSupportNeedScore() >= 85) {
      const allRemaining = getHintCandidates(hintTarget).filter(note => !hintTarget.revealedNotes.has(note));
      renderChordHint(hintTarget, "adaptive", [...hintTarget.revealedNotes, ...allRemaining]);
    }
    scheduleHintStage();
  }, delay);
}

function scheduleNextHint(fromSuccess = false) {
  if (!firstTutorialComplete || discoveries.size === 0 || hintTarget) return;
  if (hintTimer) window.clearTimeout(hintTimer);
  if (fromSuccess || !lastSuccessAt) lastSuccessAt = Date.now();
  const dueAt = lastSuccessAt + currentHintDelayMs();
  hintTimer = window.setTimeout(() => {
    hintTimer = null;
    revealNextHint();
  }, Math.max(0, dueAt - Date.now()));
}

function trackSuccessfulChord(detected) {
  const signature = detected ? chordSignature(detected) : null;
  if (!signature) {
    lastObservedChord = null;
    return;
  }
  if (signature === lastObservedChord) return;

  lastObservedChord = signature;
  consecutiveSuccesses += 1;
  frustrationScore = 0;
  lastFailedCombination = "";
  lastSuccessAt = Date.now();
  lastMeaningfulActivityAt = lastSuccessAt;
  if (earlyChordSamples.length < 4 && !earlyChordSamples.some(sample => sample.name === signature)) {
    earlyChordSamples.push({ name: signature, time: lastSuccessAt });
  }
  persistHintProgress();
  hideChordHint();
  scheduleNextHint(true);
}

function recordUnsuccessfulAttempt() {
  const failedSignature = [...selected].sort().join("+");
  if (failedSignature === lastFailedCombination) return;
  lastFailedCombination = failedSignature;
  frustrationScore = Math.min(frustrationScore + 1, 8);
  earlyFailures += 1;
  consecutiveSuccesses = 0;
  persistHintProgress();
  if (!firstTutorialComplete) return;
  if (hintTarget) {
    if (getSupportNeedScore() >= 70) {
      const remaining = getHintCandidates(hintTarget).filter(note => !hintTarget.revealedNotes.has(note));
      renderChordHint(hintTarget, "adaptive", [...hintTarget.revealedNotes, ...remaining]);
    }
    return;
  }
  if (!lastSuccessAt) return;
  if (hintTimer) window.clearTimeout(hintTimer);
  const remaining = Math.max(0, lastSuccessAt + currentHintDelayMs() - Date.now());
  hintTimer = window.setTimeout(() => {
    hintTimer = null;
    revealNextHint();
  }, remaining);
}

function initializeAdaptiveHints() {
  if (!tutorialMarkers) return;
  if (!firstTutorialComplete) {
    const major = chordPatterns.find(item => item.name === "Major");
    renderChordHint({ name: "C Major", root: 0, pattern: major }, "intro", ["C4", "E4", "G4"]);
    return;
  }
  tutorialMarkers.classList.add("hidden");
  if (discoveries.size) scheduleNextHint();
}

function updateActiveKeyFill(detected) {
  document.querySelectorAll(".key.active").forEach(key => {
    key.style.removeProperty("background");
    key.style.removeProperty("border-color");
  });
}

function applyPalette(colors, mood = "idle", root = 0) {
  document.documentElement.style.setProperty("--c1", colors[0]);
  document.documentElement.style.setProperty("--c2", colors[1]);
  document.documentElement.style.setProperty("--c3", colors[2]);
  document.documentElement.style.setProperty("--c4", colors[3]);
  document.documentElement.style.setProperty("--chord-glow", colors[0]);

  const moodHue = {
    idle: 220, major: 8, minor: 218, diminished: 255, suspended: 156,
    augmented: 302, major7: 32, minor7: 205, dominant7: 18,
    diminished7: 270, major6: 48, minor6: 188
  };
  const moodSaturation = {
    idle: 18, major: 58, minor: 38, diminished: 16, suspended: 42,
    augmented: 68, major7: 52, minor7: 34, dominant7: 62,
    diminished7: 20, major6: 48, minor6: 32
  };
  const hue = mood === "idle" ? 220 : (moodHue[mood] + root * 7 + 360) % 360;
  document.documentElement.style.setProperty("--ambient-hue", hue);
  document.documentElement.style.setProperty("--ambient-saturation", `${moodSaturation[mood] || 20}%`);
}

function applyUnresolvedGrey(count) {
  const palettes = {
    1: ["#d3d3ce", "#deded8", "#c8c9c5", "#e4e4de"],
    2: ["#bdbdb7", "#ccccca", "#b5b6b2", "#d2d2cc"],
    3: ["#9f9f99", "#b3b3ad", "#969892", "#bcbcb5"],
    4: ["#858580", "#9b9b95", "#777973", "#a6a69f"]
  };
  applyPalette(palettes[count] || palettes[4]);
  document.documentElement.style.setProperty("--ambient-hue", "220");
  document.documentElement.style.setProperty("--ambient-saturation", `${18 + count * 2}%`);
}

function addDiscovery(name, symbol, detected) {
  if (discoveries.has(name)) return;
  // Discovery reveal is handled after the session record is saved below.
  const rootName = pitchName[detected.root];
  const breakdown = detected.pattern.intervals.map(interval => {
    const noteName = pitchName[(detected.root + interval) % 12];
    return `${noteName} · ${intervalLabels[interval]}`;
  });
  discoveries.set(name, {
    symbol,
    notation: `${rootName}${chordNotation[detected.pattern.name]}`,
    breakdown,
    formula: `${detected.pattern.intervals.join("–")} semitones`,
    family: detected.pattern.family,
    notes: detected.pattern.intervals.map(interval => {
      const semitone = detected.root + interval;
      const noteName = pitchName[semitone % 12].replace("♯", "#");
      return `${noteName}${4 + Math.floor(semitone / 12)}`;
    })
  });
  sessionStorage.setItem("enchord-discoveries", JSON.stringify([...discoveries.entries()]));
  playDiscoveryJingle(detected);
  showDiscoveryReveal(name);
}

async function replayDiscovery(name) {
  const details = discoveries.get(name);
  if (!details) return;

  let chordNotes = details.notes;
  if (!Array.isArray(chordNotes) || !chordNotes.length) {
    const [rootName, ...typeParts] = name.split(" ");
    const root = pitchClass[rootName.replace("♯", "#")];
    const pattern = chordPatterns.find(item => item.name === typeParts.join(" "));
    if (root === undefined || !pattern) return;
    chordNotes = pattern.intervals.map(interval => {
      const semitone = root + interval;
      return `${pitchName[semitone % 12].replace("♯", "#")}${4 + Math.floor(semitone / 12)}`;
    });
  }

  const audio = await ensureSynth();
  if (audio) audio.triggerAttackRelease(chordNotes, "2n");
}

async function playDiscoveryJingle(detected) {
  if (!window.Tone) return;
  await Tone.start();
  if (!jingleSynth) {
    jingleSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.015, decay: 0.18, sustain: 0.12, release: 0.5 }
    }).toDestination();
    jingleSynth.volume.value = -18;
  }

  const octave = 5;
  const notesToPlay = detected.pattern.intervals.map((interval, index) => {
    const semitone = detected.root + interval;
    const raisedOctave = octave + Math.floor(semitone / 12);
    const toneName = pitchName[semitone % 12].replace("♯", "#");
    return `${toneName}${raisedOctave}`;
  });

  const start = Tone.now() + 0.12;
  notesToPlay.forEach((note, index) => {
    jingleSynth.triggerAttackRelease(note, "16n", start + index * 0.09);
  });

  const rootName = pitchName[detected.root].replace("♯", "#");
  jingleSynth.triggerAttackRelease(`${rootName}${octave + 1}`, "8n", start + notesToPlay.length * 0.09);
}

function showDiscoveryReveal(name) {
  const existing = document.querySelector(".discovery-toast");
  existing?.remove();
  const toast = document.createElement("div");
  toast.className = "discovery-toast";
  toast.innerHTML = `<span>New discovery</span><strong>${name}</strong>`;
  canvas.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("visible"));
  canvas.classList.remove("discovery-pop");
  void canvas.offsetWidth;
  canvas.classList.add("discovery-pop");
  window.setTimeout(() => {
    toast.classList.remove("visible");
    window.setTimeout(() => toast.remove(), 500);
  }, 2200);
}

function renderAchievements() {
  countElement.textContent = discoveries.size;

  const groups = [
    { title: "Major chords", families: ["major", "major6"] },
    { title: "Minor chords", families: ["minor", "minor6"] },
    { title: "Seventh chords", families: ["major7", "minor7", "dominant7", "diminished7"] },
    { title: "Suspended chords", families: ["suspended"] },
    { title: "Altered chords", families: ["diminished", "augmented"] }
  ];

  const progressData = [];

  if (!discoveries.size) {
    achievementList.innerHTML = `<p class="achievement-empty">Discover your first chord.</p>`;
  } else {
    achievementList.innerHTML = "";
  }

  for (const group of groups) {
    const entries = [...discoveries.entries()].filter(([name, details]) => {
      let family = details?.family;
      if (!family) {
        if (/Major 7|Minor 7|Dominant 7|Diminished 7/.test(name)) family = name.includes("Major 7") ? "major7" : name.includes("Minor 7") ? "minor7" : name.includes("Dominant 7") ? "dominant7" : "diminished7";
        else if (/Major 6/.test(name)) family = "major6";
        else if (/Minor 6/.test(name)) family = "minor6";
        else if (/Suspended/.test(name)) family = "suspended";
        else if (/Augmented/.test(name)) family = "augmented";
        else if (/Diminished/.test(name)) family = "diminished";
        else if (/Minor/.test(name)) family = "minor";
        else if (/Major/.test(name)) family = "major";
      }
      return group.families.includes(family);
    });

    const roots = new Set(entries.map(([name, details]) => details?.symbol || name.split(" ")[0]).filter(Boolean));
    const section = document.createElement("section");
    section.className = "discovery-group";
    section.innerHTML = `
      <div class="group-heading">
        <h3>${group.title}</h3>
        <span>${roots.size}/12 roots</span>
      </div>
      <div class="group-progress"><span style="width:${Math.min(100, roots.size / 12 * 100)}%"></span></div>
      <div class="group-chords"></div>`;

    const chordContainer = section.querySelector(".group-chords");
    if (entries.length) {
      chordContainer.innerHTML = entries.map(([name, details]) => `
        <div class="achievement compact">
          <span class="achievement-symbol">${details?.symbol || name.split(" ")[0]}</span>
          <div class="achievement-info">
            <span class="achievement-title-row">
              <span class="achievement-name">${name}</span>
              <button class="replay-chord" type="button" data-replay="${encodeURIComponent(name)}" aria-label="Replay ${name}" title="Replay chord">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8H3Z"/><path d="M13 7a4 4 0 0 1 0 6M15 4.5a7.5 7.5 0 0 1 0 11"/></svg>
              </button>
            </span>
            <span class="achievement-notation">${details?.notation || name}</span>
            <span class="achievement-breakdown">${details?.breakdown ? details.breakdown.join(" · ") : ""}</span>
          </div>
        </div>`).join("");
    } else {
      chordContainer.innerHTML = `<p class="group-empty">No discoveries</p>`;
    }
    achievementList.appendChild(section);

    progressData.push({ title: group.title, roots: roots.size, discoveries: entries.length });
  }

  const leader = [...progressData].sort((a, b) => b.roots - a.roots || b.discoveries - a.discoveries)[0];
  const ring = countElement.closest(".achievement-ring");
  const fill = ring?.querySelector(".progress-fill");
  const found = leader?.roots || 0;
  const remaining = Math.max(0, 12 - found);
  const percent = discoveries.size ? found / 12 * 100 : 0;

  if (fill) fill.style.strokeDashoffset = `${100 - percent}`;
  if (ring) {
    ring.setAttribute("aria-valuenow", String(found));
    ring.setAttribute("aria-valuetext", leader && found
      ? `${leader.title}: ${found} of 12 roots, ${remaining} left`
      : "No roots discovered yet");
    ring.title = leader && found
      ? `${leader.title}: ${remaining} ${remaining === 1 ? "root" : "roots"} left`
      : "Discover your first chord";
  }
}

achievementList.addEventListener("click", event => {
  const replayButton = event.target.closest(".replay-chord");
  if (!replayButton) return;
  event.stopPropagation();
  replayDiscovery(decodeURIComponent(replayButton.dataset.replay));
});

function clearNotes() {
  selected.clear();
  document.querySelectorAll(".key").forEach(key => {
    key.classList.remove("active");
    key.setAttribute("aria-pressed", "false");
  });
  applyPalette(["#d8d8d2", "#e4e4de", "#cbcdd0", "#e9e8e2"]);
  lastAutoPlayed = "";
  canvas.classList.remove("chord");
  updateInterface();
  if (hintPending) revealNextHint();
}

document.querySelector(".achievements-button").addEventListener("click", event => {
  achievements.classList.add("open");
  achievements.setAttribute("aria-hidden", "false");
  event.currentTarget.setAttribute("aria-expanded", "true");
});

document.querySelector("#closeAchievements").addEventListener("click", () => {
  achievements.classList.remove("open");
  achievements.setAttribute("aria-hidden", "true");
  document.querySelector(".achievements-button").setAttribute("aria-expanded", "false");
});

document.querySelector(".brand")?.addEventListener("click", clearNotes);

const moodPalettes = {
  major: ["#ffae7d", "#ffd66e", "#72c8a4", "#809cff"],
  minor: ["#6aa7c8", "#858bd1", "#b18bc2", "#74bba9"],
  diminished: ["#74758a", "#9a7d98", "#668789", "#a68a72"],
  suspended: ["#73c7b1", "#b8d78d", "#70bdd8", "#d8ca76"],
  augmented: ["#ff6878", "#ffb23e", "#be69df", "#5fa8ff"],
  major7: ["#ffd36f", "#ff9db0", "#70cba2", "#7ba8ef"],
  minor7: ["#62aeb5", "#7d95c9", "#a68bc9", "#cf8eaa"],
  dominant7: ["#ff765f", "#ffc44d", "#3bb9a5", "#a27bd2"],
  diminished7: ["#666d8f", "#8a7497", "#567f7e", "#977462"],
  major6: ["#ffad70", "#efd15d", "#75c79a", "#75acd8"],
  minor6: ["#72aeb7", "#98a985", "#bd8ba4", "#6f91c5"]
};

const blobNodes = [...document.querySelectorAll(".blob")];
const mouse = { x: -1000, y: -1000, active: false };

const blobStarts = [
  [0.06, 0.08], [0.72, 0.12], [0.12, 0.72], [0.68, 0.68]
];

const blobs = blobNodes.map((element, index) => {
  element.style.left = "0";
  element.style.right = "auto";
  element.style.top = "0";
  element.style.bottom = "auto";
  const angle = index * Math.PI * 0.5;
  const [startX, startY] = blobStarts[index];
  return {
    element,
    index,
    x: window.innerWidth * startX,
    y: window.innerHeight * startY,
    vx: Math.cos(angle) * 0.35,
    vy: Math.sin(angle) * 0.35,
    phase: angle
  };
});

canvas.addEventListener("pointermove", event => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouse.active = true;
});
canvas.addEventListener("pointerleave", () => { mouse.active = false; });

let previousTime = performance.now();
function animateBlobs(time) {
  const dt = Math.min((time - previousTime) / 16.67, 2);
  previousTime = time;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const chordMode = canvas.classList.contains("chord");

  for (let i = 0; i < blobs.length; i++) {
    const blob = blobs[i];
    const seconds = time * 0.001;

    if (chordMode) {
      const flowCenters = [
        [0.18, 0.20], [0.78, 0.18], [0.20, 0.76], [0.76, 0.72]
      ];
      const [baseX, baseY] = flowCenters[i];
      const angle = seconds * (0.20 + i * 0.018) + blob.phase;
      const targetX = width * baseX + Math.cos(angle * (1.15 + i * .07)) * width * 0.12;
      const targetY = height * baseY + Math.sin(angle * (0.82 + i * .09)) * height * 0.14;
      blob.vx += (targetX - blob.x) * 0.0018 * dt;
      blob.vy += (targetY - blob.y) * 0.0018 * dt;
    } else {
      const idlePhase = seconds * (0.18 + i * 0.012) + blob.phase;
      const driftX = width * (0.12 + i * 0.20) + Math.cos(idlePhase) * width * 0.20;
      const driftY = height * (0.14 + (i % 2) * 0.52) + Math.sin(idlePhase * 1.27) * height * 0.22;
      const targetX = Math.max(-width * 0.05, Math.min(width * 0.92, driftX));
      const targetY = Math.max(-height * 0.04, Math.min(height * 0.86, driftY));
      blob.vx += (targetX - blob.x) * 0.0012 * dt;
      blob.vy += (targetY - blob.y) * 0.0012 * dt;
    }

    for (let j = i + 1; j < blobs.length; j++) {
      const other = blobs[j];
      const dx = other.x - blob.x;
      const dy = other.y - blob.y;
      const distance = Math.max(Math.hypot(dx, dy), 1);
      const influence = chordMode ? 520 : 260;
      if (distance < influence) {
        const force = (influence - distance) / influence * (chordMode ? 0.018 : 0.012);
        const normalX = dx / distance;
        const normalY = dy / distance;
        blob.vx -= normalX * force * dt;
        blob.vy -= normalY * force * dt;
        other.vx += normalX * force * dt;
        other.vy += normalY * force * dt;
      }
    }

    if (mouse.active) {
      const dx = blob.x - mouse.x;
      const dy = blob.y - mouse.y;
      const distance = Math.max(Math.hypot(dx, dy), 1);
      if (distance < 280) {
        const force = (280 - distance) / 280 * (chordMode ? 0.11 : 0.055);
        blob.vx += dx / distance * force * dt;
        blob.vy += dy / distance * force * dt;
      }
    }

    blob.vx *= chordMode ? 0.985 : 0.978;
    blob.vy *= chordMode ? 0.985 : 0.978;
    blob.x += blob.vx * dt;
    blob.y += blob.vy * dt;

    const margin = 150;
    blob.x = Math.max(-margin, Math.min(width - 250, blob.x));
    blob.y = Math.max(-margin, Math.min(height - 250, blob.y));

    const scale = chordMode ? 1.08 + Math.sin(seconds * 0.8 + i) * 0.08 : 0.82 + Math.sin(seconds * 0.45 + i) * 0.05;
    const rotation = Math.sin(seconds * (0.18 + i * 0.02) + blob.phase) * 18;
    blob.element.style.transform = `translate3d(${blob.x}px, ${blob.y}px, 0) scale(${scale}) rotate(${rotation}deg)`;
  }

  requestAnimationFrame(animateBlobs);
}

requestAnimationFrame(animateBlobs);
renderAchievements();
initializeAdaptiveHints();

const cursorOrb = document.querySelector(".cursor-orb");
const cursorTrail = document.querySelector(".cursor-trail");
let cursorX = window.innerWidth / 2;
let cursorY = window.innerHeight / 2;
let orbX = cursorX;
let orbY = cursorY;
let previousCursorX = cursorX;
let previousCursorY = cursorY;
let previousCursorTime = 0;
let previousCursorDelta = { x: 0, y: 0, speed: 0 };
let cursorReversals = [];
let lastCursorSupportSignalAt = Number.NEGATIVE_INFINITY;

function observeCursorStrain(event, dx, dy) {
  if (!piano.contains(event.target) || !selected.size || detectChord()) return;
  if (event.pointerType === "touch") return;

  const now = event.timeStamp;
  const elapsed = Math.max(1, now - previousCursorTime);
  const speed = Math.hypot(dx, dy) / elapsed * 1000;
  const previousSpeed = previousCursorDelta.speed;
  if (speed >= 700 && previousSpeed >= 700) {
    const dot = dx * previousCursorDelta.x + dy * previousCursorDelta.y;
    const normalizedDot = dot / (Math.hypot(dx, dy) * Math.hypot(previousCursorDelta.x, previousCursorDelta.y));
    if (normalizedDot < -0.62) cursorReversals.push(now);
  }

  cursorReversals = cursorReversals.filter(time => now - time <= 4200);
  previousCursorTime = now;
  previousCursorDelta = { x: dx, y: dy, speed };

  if (cursorReversals.length >= 5 && now - lastCursorSupportSignalAt >= 7000) {
    cursorReversals = [];
    lastCursorSupportSignalAt = now;
    cursorStressAt = Date.now();
    // This is a soft, local support signal—not a stored cursor trail or a displayed attention score.
    frustrationScore = Math.min(frustrationScore + 1, 8);
    persistHintProgress();
    accelerateSupportHint();
  }
}

function accelerateSupportHint() {
  if (!firstTutorialComplete || discoveries.size === 0) return;
  if (hintTarget) {
    if (getSupportNeedScore() >= 65) {
      const remaining = getHintCandidates(hintTarget).filter(note => !hintTarget.revealedNotes.has(note));
      renderChordHint(hintTarget, "adaptive", [...hintTarget.revealedNotes, ...remaining]);
    }
    return;
  }
  if (hintTimer) window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    hintTimer = null;
    revealNextHint();
  }, getSupportNeedScore() >= 75 ? 900 : 1800);
}

canvas.addEventListener("pointermove", event => {
  cursorX = event.clientX;
  cursorY = event.clientY;
  cursorOrb?.classList.add("visible");

  const dx = cursorX - previousCursorX;
  const dy = cursorY - previousCursorY;
  observeCursorStrain(event, dx, dy);
  const speed = Math.hypot(dx, dy);
  if (speed > 3 && cursorTrail) {
    const drop = document.createElement("span");
    drop.className = "cursor-drop";
    drop.style.left = `${cursorX}px`;
    drop.style.top = `${cursorY}px`;
    drop.style.setProperty("--drift-x", `${-dx * 1.8 + (Math.random() - .5) * 18}px`);
    drop.style.setProperty("--drift-y", `${-dy * 1.2 + (Math.random() - .5) * 18}px`);
    drop.style.setProperty("--drift-r", `${Math.round((Math.random() - .5) * 180)}deg`);
    const hue = getComputedStyle(document.documentElement).getPropertyValue("--ambient-hue").trim() || "220";
    drop.style.setProperty("--trail-color", `hsla(${hue}, 55%, 58%, .24)`);
    cursorTrail.appendChild(drop);
    window.setTimeout(() => drop.remove(), 550);
  }
  previousCursorX = cursorX;
  previousCursorY = cursorY;
});

canvas.addEventListener("pointerleave", () => cursorOrb?.classList.remove("visible"));
canvas.addEventListener("pointerdown", () => cursorOrb?.classList.add("pressed"));
canvas.addEventListener("pointerup", () => cursorOrb?.classList.remove("pressed"));

function animateCursor() {
  orbX += (cursorX - orbX) * 0.42;
  orbY += (cursorY - orbY) * 0.42;
  const dx = cursorX - orbX;
  const dy = cursorY - orbY;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI + 90;
  const stretch = Math.min(1.55, 1 + Math.hypot(dx, dy) / 38);
  if (cursorOrb) {
    cursorOrb.style.left = `${orbX}px`;
    cursorOrb.style.top = `${orbY}px`;
    cursorOrb.style.transform = `translate(-50%, -50%) rotate(${angle}deg) scale(${stretch}, ${1 / Math.sqrt(stretch)})`;
  }
  requestAnimationFrame(animateCursor);
}
animateCursor();

document.addEventListener("pointerover", event => {
  if (event.target.closest("button, [role='button']")) {
    cursorOrb?.classList.add("interactive");
  }
});

document.addEventListener("pointerout", event => {
  if (event.target.closest("button, [role='button']")) {
    cursorOrb?.classList.remove("interactive");
  }
});
