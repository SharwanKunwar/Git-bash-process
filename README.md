# ShortConcept

ShortConcept is a frontend-focused web application that transforms long videos into smaller, structured learning segments.

## What it does

- Accepts **YouTube URLs** and **uploaded video files**.
- Reads total video duration and splits it into equal chunks.
- Generates a clickable playlist (`Part 1`, `Part 2`, ...).
- Clicking a segment seeks the player to the right timestamp and starts playback.
- Supports playback speed (`1x`, `1.5x`, `2x`).
- Saves state to local storage:
  - last source metadata
  - generated segments
  - completed segments
  - resume playback position

## Run locally

Because this is a static app, you can run it with any simple file server.

Example using Python:

```bash
python -m http.server 8000
```

Then open: `http://localhost:8000`

## Tech used

- HTML5 + CSS3
- Vanilla JavaScript
- YouTube IFrame API
- HTML5 video API
