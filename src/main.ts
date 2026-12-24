import './styles.css';
import { Game } from './game/Game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const game = new Game(canvas, hudRoot);
game.start().catch((err) => {
  console.error('Failed to start Yum Yum’s Bakery:', err);
  hudRoot.innerHTML = `<div style="padding:32px;color:#fff;font-family:monospace">Error initializing game engine: ${String(err)}</div>`;
});
