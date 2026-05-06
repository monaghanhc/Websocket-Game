import Phaser from "phaser";
import type { GameSnapshot, PlayerInput } from "@dungeon-party/shared";
import type { NetworkClient } from "../network/NetworkClient";

export const mobileInput = {
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  attack: false,
  q: false,
  e: false,
  r: false
};

function isTyping(): boolean {
  const active = document.activeElement as HTMLElement | null;
  return active?.tagName === "INPUT" || active?.tagName === "TEXTAREA";
}

export class InputManager {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private seq = 0;
  private lastSent = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly network: NetworkClient
  ) {
    this.cursors = scene.input.keyboard!.createCursorKeys();
    this.keys = scene.input.keyboard!.addKeys("W,A,S,D,J,Q,E,R") as Record<string, Phaser.Input.Keyboard.Key>;
  }

  update(snapshot: GameSnapshot, time: number): void {
    if (time - this.lastSent < 33) return;
    this.lastSent = time;

    const local = snapshot.players.find((player) => player.id === this.network.playerId);
    if (!local || isTyping()) return;

    const pointer = this.scene.input.activePointer;
    const camera = this.scene.cameras.main;
    const worldPoint = pointer.positionToCamera(camera) as Phaser.Math.Vector2;
    let aimX = worldPoint.x - local.x;
    let aimY = worldPoint.y - local.y;
    if (Math.hypot(aimX, aimY) < 8) {
      aimX = mobileInput.aimX;
      aimY = mobileInput.aimY;
    }

    const input: PlayerInput = {
      seq: this.seq++,
      up: this.cursors.up.isDown || this.keys.W.isDown || mobileInput.moveY < -0.22,
      down: this.cursors.down.isDown || this.keys.S.isDown || mobileInput.moveY > 0.22,
      left: this.cursors.left.isDown || this.keys.A.isDown || mobileInput.moveX < -0.22,
      right: this.cursors.right.isDown || this.keys.D.isDown || mobileInput.moveX > 0.22,
      aim: { x: aimX, y: aimY },
      attack: pointer.isDown || this.keys.J.isDown || mobileInput.attack,
      abilities: {
        q: Phaser.Input.Keyboard.JustDown(this.keys.Q) || mobileInput.q,
        e: Phaser.Input.Keyboard.JustDown(this.keys.E) || mobileInput.e,
        r: Phaser.Input.Keyboard.JustDown(this.keys.R) || mobileInput.r
      },
      sentAt: performance.now()
    };

    this.network.sendInput(input);
  }
}
