import * as THREE from "three";
import { Game } from "./game.js";

const canvas = document.getElementById("game-canvas");
const startScreen = document.getElementById("start-screen");
const startBtn = document.getElementById("start-btn");

let game = null;

function startGame() {
  startScreen.classList.add("hidden");
  if (game) game.dispose();
  game = new Game(canvas);
  game.start();
  canvas.focus();
}

startBtn.addEventListener("click", startGame);

window.addEventListener("keydown", (e) => {
  if (e.code === "Enter" && !startScreen.classList.contains("hidden")) {
    startGame();
  }
});
