# Color-Runner
Color Runner is a Web-Game that revolves around the concepts of color theory, it is set in a 2D world inspired from games like Jetpack Joyride and Subway Surfers, built with vanilla JavaScript and HTML5 Canvas (no libraries, no build step).
You are a runner escaping a guard. Collect the colours of your chosen wheel, avoid their opposites, and keep running.

## Play it

**Live game:** https://github.com/Abhimanyu992/Color-Runner

Or run it locally: download this repository and open `index.html` in any modern browser. Nothing to install.

## Required links (Color Theory Game Programming Assignment)

- **AI chat history (PDF, selectable text):** [PDF analysis for game design - Claude.pdf](https://github.com/user-attachments/files/35580945/PDF.analysis.for.game.design.-.Claude.pdf)

## How to play

- **Space / Up:** jump, press again in mid-air for a double jump (press it late to reach higher coins)
- **Down:** tap soon after jumping to cancel the jump; hold while falling to fall faster
- **Menu:** Left/Right = difficulty, W = colour wheel (RGB or CMY), Up/Down = starting streak (Jailbreaker and Havoc Wreaker), T = tutorial, Enter = start
- **H** toggles debug text, **K** toggles coin-type letters while debugging

## The colour-theory idea

- Your **wheel** decides the rules. On RGB, red, green and blue coins are correct and their opposites (cyan, magenta, yellow) are wrong. CMY is the reverse.
- Each colour pairs with its complement: **R/M = coins, G/Y = gold, B/C = score**. A correct coin gives a power-up. The wrong opposite gives a penalty.
- Collect all three correct colours within 30 seconds for the **WHITE power**: magnet, obstacle shield, 2x score and an instant shake.
- Gold coins are neutral (+1 coin). A wrong coin brings the guard on screen, and a second one catches you.
- Final score = distance score x coins collected.

## Difficulties

Thief, Bandit, Jailbreaker and Havoc Wreaker differ in speed growth, streak size, coin mix, obstacle density, power-up strength and scenery (green and calm to red and dangerous).

## Project structure

| File | Purpose |
|---|---|
| `index.html`, `style.css` | Page and canvas |
| `game.js` | Game loop, states, physics, spawner, chaser, effects, tutorial |
| `colors.js` | Colour engine: RGB/HSL conversion, wheels, complements, rule checking, seeded random |
| `colors.test.js` | Tests for the colour engine (`node colors.test.js`) |
| `color-lab.html` | Visual tool for exploring the colour engine |

## Credits

Made by Abhimanyu Tayal. Built with the help of an AI assistant; the full conversation is linked above.
