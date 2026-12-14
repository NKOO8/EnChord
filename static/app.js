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
let discoveries = new Set(JSON.parse(sessionStorage.getItem("enchord-discoveries") || "[]"));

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
  key.innerHTML = `<span class="key-label">${label}</span>`;
  key.addEventListener("click", () => toggleNote(note, key));
  piano.appendChild(key);
}

async function ensureSynth() {
  if (!window.Tone) return null;
  await Tone.start();
  if (!synth) {
    synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.28, release: 1.2 }
    }).toDestination();
    synth.volume.value = -8;
  }
  return synth;
}

async function toggleNote(note, key) {
  if (selected.has(note)) {
    selected.delete(note);
  } else if (selected.size < 4) {
    selected.add(note);
  } else {
    const first = selected.values().next().value;
    selected.delete(first);
    document.querySelector(`[data-note="${first}"]`)?.classList.remove("active");
    document.querySelector(`[data-note="${first}"]`)?.setAttribute("aria-pressed", "false");
    selected.add(note);
  }

  key.classList.toggle("active", selected.has(note));
  key.setAttribute("aria-pressed", selected.has(note) ? "true" : "false");

  const audio = await ensureSynth();
  if (audio && selected.has(note)) audio.triggerAttackRelease(note, "8n");
  updateInterface();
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
  if (!selected.size) {
    statusLabel.textContent = "Silence";
    chordName.textContent = "Play a chord";
    chordHint.textContent = "Choose up to four notes";
  } else if (detected) {
    const discovery = `${pitchName[detected.root]} ${detected.pattern.name}`;
    statusLabel.textContent = detected.pattern.family;
    chordName.textContent = discovery;
    chordHint.textContent = "Discovered";
    applyPalette(detected.pattern.colors);
    addDiscovery(discovery, pitchName[detected.root]);
  } else {
    statusLabel.textContent = `${selected.size} note${selected.size === 1 ? "" : "s"} selected`;
    chordName.textContent = selected.size === 1 ? pitchName[notePitchClass([...selected][0])] : "Unresolved";
    chordHint.textContent = selected.size === 1 ? "Add another note" : "Try another combination";
    applyPalette(["#d8d8d2", "#e4e4de", "#cbcdd0", "#e9e8e2"]);
  }

  renderAchievements();
}

function applyPalette(colors) {
  document.documentElement.style.setProperty("--c1", colors[0]);
  document.documentElement.style.setProperty("--c2", colors[1]);
  document.documentElement.style.setProperty("--c3", colors[2]);
  document.documentElement.style.setProperty("--c4", colors[3]);
}

function addDiscovery(name, symbol) {
  if (discoveries.has(name)) return;
  discoveries.add(name);
  sessionStorage.setItem("enchord-discoveries", JSON.stringify([...discoveries].map(item => item)));
}

function renderAchievements() {
  countElement.textContent = discoveries.size;
  if (!discoveries.size) {
    achievementList.innerHTML = `<p class="achievement-empty">No discoveries yet.<br>Build a recognized chord to begin.</p>`;
    return;
  }

  achievementList.innerHTML = [...discoveries].map(name => {
    const symbol = name.split(" ")[0];
    return `<div class="achievement"><span class="achievement-symbol">${symbol}</span><span class="achievement-name">${name}</span></div>`;
  }).join("");
}

function clearNotes() {
  selected.clear();
  document.querySelectorAll(".key").forEach(key => {
    key.classList.remove("active");
    key.setAttribute("aria-pressed", "false");
  });
  applyPalette(["#d8d8d2", "#e4e4de", "#cbcdd0", "#e9e8e2"]);
  updateInterface();
}

async function playSelectedChord() {
  if (!selected.size) return;
  const audio = await ensureSynth();
  if (audio) audio.triggerAttackRelease([...selected], "2n");
}

document.querySelector("#clearNotes").addEventListener("click", clearNotes);
document.querySelector("#playChord").addEventListener("click", playSelectedChord);
document.querySelector(".brand").addEventListener("click", clearNotes);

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

renderAchievements();
