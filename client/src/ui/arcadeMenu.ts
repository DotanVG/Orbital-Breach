const CSS = `
  .ob-arcade-menu {
    position: fixed;
    inset: 0;
    z-index: 400;
    display: grid;
    place-items: center;
    padding: 12px;
    box-sizing: border-box;
    overflow: auto;
    background: radial-gradient(ellipse at 50% 40%, #123045, #080c14 65%);
    color: #e8fcff;
    font: 14px/1.35 system-ui, sans-serif;
    text-align: center;
  }
  .ob-arcade-menu section { max-width: 26rem; }
  .ob-arcade-menu p { margin: 8px 0 12px; color: #b1c2d8; }
  .ob-arcade-menu h1 { margin: 0; font-size: clamp(24px, 7vw, 42px); line-height: 1.1; }
  .ob-arcade-menu .ob-arcade-tag { margin: 0 0 4px; color: #82f5ff; text-transform: uppercase; letter-spacing: .18em; font-size: 10px; font-weight: 700; }
  .ob-arcade-menu button {
    min-height: 44px;
    padding: 7px 18px;
    background: #82f5ff;
    color: #07151c;
    border: 0;
    border-radius: 5px;
    font: inherit;
    font-weight: 750;
    cursor: pointer;
  }
  .ob-arcade-menu button:focus-visible { outline: 3px solid white; outline-offset: 3px; }
`;

let injected = false;

/** A user gesture starts a local bot match; mounting the game does not start a match. */
export function showArcadeMenu(onPlay: () => void): HTMLElement {
  if (!injected) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);
    injected = true;
  }
  const root = document.createElement("main");
  root.id = "arcade-menu";
  root.className = "ob-arcade-menu";
  root.innerHTML = `<section aria-labelledby="arcade-game-title">
    <p class="ob-arcade-tag">Arcade • Solo</p>
    <h1 id="arcade-game-title">Orbital Breach</h1>
    <p>Reach the enemy gate or freeze the enemy team. Play locally against bots.</p>
    <button type="button">Play solo</button>
  </section>`;
  root.querySelector("button")!.addEventListener("click", onPlay, { once: true });
  document.body.append(root);
  return root;
}
