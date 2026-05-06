import { useRef, useState } from "react";
import { mobileInput } from "../game/InputManager";

export function MobileControls() {
  const stickRef = useRef<HTMLDivElement>(null);
  const [nub, setNub] = useState({ x: 0, y: 0 });

  function updateStick(clientX: number, clientY: number) {
    const rect = stickRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const length = Math.min(1, Math.hypot(dx, dy) / (rect.width * 0.38));
    const angle = Math.atan2(dy, dx);
    const x = Math.cos(angle) * length;
    const y = Math.sin(angle) * length;
    mobileInput.moveX = x;
    mobileInput.moveY = y;
    if (length > 0.15) {
      mobileInput.aimX = x;
      mobileInput.aimY = y;
    }
    setNub({ x: x * 34, y: y * 34 });
  }

  function releaseStick() {
    mobileInput.moveX = 0;
    mobileInput.moveY = 0;
    setNub({ x: 0, y: 0 });
  }

  function pulse(slot: "attack" | "q" | "e" | "r") {
    mobileInput[slot] = true;
    window.setTimeout(() => {
      mobileInput[slot] = false;
    }, 130);
  }

  return (
    <div className="mobile-controls">
      <div
        ref={stickRef}
        className="joystick"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          updateStick(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => updateStick(event.clientX, event.clientY)}
        onPointerUp={releaseStick}
        onPointerCancel={releaseStick}
      >
        <span style={{ transform: `translate(${nub.x}px, ${nub.y}px)` }} />
      </div>
      <div className="mobile-buttons">
        <button className="mobile-attack" onPointerDown={() => pulse("attack")}>Atk</button>
        <button onPointerDown={() => pulse("q")}>Q</button>
        <button onPointerDown={() => pulse("e")}>E</button>
        <button onPointerDown={() => pulse("r")}>R</button>
      </div>
    </div>
  );
}
