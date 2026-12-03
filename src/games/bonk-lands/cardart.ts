import { AREAS, REWARD_COLOR, type Reward, type RewardKind } from './config';
import { INK, drawBoss, drawHero, drawResource, oval } from './art';
import { fmtReward, type Enemy } from './engine';

type G = CanvasRenderingContext2D;
const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';

function rewardIcon(g: G, kind: RewardKind, x: number, y: number) {
  g.fillStyle = '#fff';
  g.beginPath();
  if (kind === 'maxHp') {
    g.arc(x - 3, y - 2, 3.6, Math.PI, 0);
    g.arc(x + 3, y - 2, 3.6, Math.PI, 0);
    g.lineTo(x, y + 7);
    g.closePath();
  } else if (kind === 'damage') {
    // sword
    g.moveTo(x + 7, y - 7);
    g.lineTo(x + 6, y - 2);
    g.lineTo(x - 1, y + 4);
    g.lineTo(x - 4, y + 1);
    g.lineTo(x + 2, y - 6);
    g.closePath();
    g.rect(x - 7, y + 3, 5, 4);
  } else {
    g.rect(x - 2.4, y - 7, 4.8, 14);
    g.rect(x - 7, y - 2.4, 14, 4.8);
  }
  g.fill();
}

/** Floating tag showing exactly what you get for breaking / beating something. */
function badge(g: G, x: number, y: number, reward: Reward) {
  const text = fmtReward(reward);
  g.font = `800 14px ${FONT}`;
  const w = g.measureText(text).width + 30;
  g.beginPath();
  g.roundRect(x - w / 2, y - 11, w, 22, 11);
  g.fillStyle = REWARD_COLOR[reward.kind];
  g.fill();
  g.lineWidth = reward.rare ? 3 : 2.5;
  g.strokeStyle = reward.rare ? '#ffe45e' : INK;
  g.stroke();
  rewardIcon(g, reward.kind, x - w / 2 + 12, y);
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, x - w / 2 + 22, y + 1);
}


/** Card art for the arcade hub. */
export function drawCardArt(canvas: HTMLCanvasElement) {
  canvas.width = 640;
  canvas.height = 360;
  const g = canvas.getContext('2d')!;
  g.fillStyle = AREAS[0].ground;
  g.fillRect(0, 0, 640, 360);
  g.scale(2, 2);
  g.lineJoin = 'round';
  oval(g, 80, 130, 90, 40, AREAS[0].ground2, 0);
  oval(g, 250, 60, 90, 40, AREAS[0].ground2, 0);
  const tree = (x: number, y: number) =>
    drawResource(g, { type: 'tree', area: 0, x, y, r: 17, hp: 1, maxHp: 1, reward: { kind: 'maxHp', amount: 8, rare: false }, dead: 0, shake: 0, grow: 1, hurt: 0 }, 0);
  tree(46, 130);
  drawResource(g, { type: 'rock', area: 0, x: 266, y: 146, r: 26, hp: 1, maxHp: 1, reward: { kind: 'damage', amount: 2, rare: false }, dead: 0, shake: 0, grow: 1, hurt: 0 }, 0);
  badge(g, 46, 18, { kind: 'maxHp', amount: 8, rare: false });
  badge(g, 266, 96, { kind: 'damage', amount: 2, rare: false });
  g.save();
  g.translate(150, 132);
  g.scale(1.5, 1.5);
  drawHero(g, 0, 0, { facing: 0.2, walk: 0, moving: false, swing: -1, weapon: 'chicken', flash: false, time: 0.4 });
  g.restore();
  drawBoss(g, { area: 0, x: 244, y: 62, facing: Math.PI, walk: 0, windup: 0, flash: 0, aggro: true } as Enemy, 0);
}
