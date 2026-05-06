import { useEffect, useRef } from "react";
import Phaser from "phaser";
import type { NetworkClient } from "../network/NetworkClient";
import { PhaserScene } from "../game/PhaserScene";

export function GameCanvas({ network }: { network: NetworkClient }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    const scene = new PhaserScene(network);
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      backgroundColor: "#17140f",
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight
      },
      render: {
        antialias: true,
        pixelArt: false
      },
      scene
    });

    return () => {
      game.destroy(true);
    };
  }, [network]);

  return <div ref={containerRef} className="game-canvas" />;
}
