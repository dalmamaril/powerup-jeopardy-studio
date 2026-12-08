# ⚡ Power-Up Jeopardy & Trivia Studio

Multi-device party trivia and Jeopardy web studio built with **React**, **TypeScript**, **Tailwind CSS**, and **PeerJS**.

## Quick Start
```bash
npm install
npm run dev
```

## Build for Production
```bash
npm run build
```

## Screen Modes
- **Shared Stage Display (Default):** Main TV/projector view showing categories, clues, timers, and lock-in checkmarks without revealing secret armed powers or answers.
- **Separate Host Companion Window (`?mode=host&room=XXXX` or `🕵️ Host View`):** Join from a separate window or device using the Room Code to privately monitor armed powers, targets, wagers, and submitted answers.
- **Player Phone Controller (`?mode=phone&room=XXXX`):** Lets players submit wagers/answers and stack secret power-ups on their phones.
