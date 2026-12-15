# EnChord

A minimal, single-page piano for discovering and collecting chords.

## GitHub Pages

The site is static and deploys automatically through `.github/workflows/pages.yml` when changes are pushed to `main`.

Before deployment, enable GitHub Pages in repository settings:

1. Open **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Push to `main`.

The deployed entry point is `index.html`; it loads `static/style.css` and `static/app.js` directly.

## Optional local Flask development

```bash
python -m pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000`.

## Features

- C4–C5 chromatic outlined piano
- Synthesized audio through Tone.js
- Animated gradient feedback for 1–4 selected notes
- Common chord recognition
- Session-based achievement collection

- BTW this is mostly vibecoded i get its kinda mid :(
