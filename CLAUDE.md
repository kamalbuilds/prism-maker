# prism-maker

## Visual rules

- Always read @DESIGN.md before generating any UI.
- Do not invent colours, fonts, radii, or spacing outside DESIGN.md. Add new tokens to DESIGN.md first, in its existing format, with a computed contrast ratio if the token carries text.
- Use semantic tokens (CSS variables named after DESIGN.md colors), never raw hex, in components.
- Every figure on screen is read from /api/state. Never type a number into the UI.
- The web UI lives in web/ (Vite and React). `web/.uicraft-read.json` is the Design Read lock: run `uicraft contract` and paste it into any child agent prompt before it touches UI.
- Gates: `uicraft gate --cwd web`, the tasteskill inspector with `--app`, and the hallmark slop test.
