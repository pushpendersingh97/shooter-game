import * as THREE from "three";

const ARENA_SIZE = 36;
const WALL_HEIGHT = 5;
const PLAYER_SPEED = 12;
const TURN_SPEED = 2.2;
const BULLET_SPEED = 45;
const BULLET_DAMAGE = 25;
const FIRE_COOLDOWN = 0.35;
const MAX_HP = 100;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.running = false;
    this.gameOver = false;
    this.score = 0;

    this.keys = {};
    this.bullets = [];
    this.lastShot = 0;
    this.enemyLastShot = 0;

    this.player = { hp: MAX_HP, angle: 0 };
    this.enemy = {
      hp: MAX_HP,
      mesh: null,
      body: null,
      angle: Math.PI,
      state: "patrol",
      patrolTarget: new THREE.Vector3(),
      moveTimer: 0,
    };

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._buildArena();
    this._createEnemy();
    this._createGun();
    this._bindInput();
    this._pickEnemyPatrolTarget();

    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);
    this._resize();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1117);
    this.scene.fog = new THREE.Fog(0x0d1117, 20, 55);

    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
    this.camera.position.set(0, 1.7, 12);
    this.scene.add(this.camera);
  }

  _initLights() {
    const ambient = new THREE.AmbientLight(0x404060, 0.6);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff5e6, 1.2);
    sun.position.set(15, 25, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    this.scene.add(sun);

    const fill = new THREE.PointLight(0x4cc9f0, 0.4, 40);
    fill.position.set(-10, 4, -10);
    this.scene.add(fill);

    const fill2 = new THREE.PointLight(0xf72585, 0.3, 40);
    fill2.position.set(10, 4, 10);
    this.scene.add(fill2);
  }

  _buildArena() {
    const half = ARENA_SIZE / 2;

    const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, 18, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1b263b,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const gridHelper = new THREE.GridHelper(ARENA_SIZE, 18, 0x3a506b, 0x1c2541);
    gridHelper.position.y = 0.02;
    this.scene.add(gridHelper);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x415a77,
      roughness: 0.7,
      metalness: 0.2,
    });

    const wallGeo = new THREE.BoxGeometry(ARENA_SIZE, WALL_HEIGHT, 0.8);
    const walls = [
      [0, WALL_HEIGHT / 2, -half],
      [0, WALL_HEIGHT / 2, half],
      [-half, WALL_HEIGHT / 2, 0],
      [half, WALL_HEIGHT / 2, 0],
    ];
    const wallRot = [0, 0, Math.PI / 2, Math.PI / 2];

    walls.forEach(([x, y, z], i) => {
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(x, y, z);
      wall.rotation.y = wallRot[i];
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
    });

    this._addObstacles();
  }

  _addObstacles() {
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x5c677d,
      roughness: 0.6,
      metalness: 0.3,
    });

    const positions = [
      [8, 1.5, 8, 3, 3, 3],
      [-8, 1.5, -6, 2.5, 3, 4],
      [6, 1, -10, 4, 2, 2],
      [-10, 1.25, 5, 2, 2.5, 5],
    ];

    this.obstacles = [];

    positions.forEach(([x, y, z, w, h, d]) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const box = new THREE.Mesh(geo, boxMat);
      box.position.set(x, y, z);
      box.castShadow = true;
      box.receiveShadow = true;
      this.scene.add(box);
      this.obstacles.push(box);
    });
  }

  _createEnemy() {
    const group = new THREE.Group();

    const bodyGeo = new THREE.CapsuleGeometry(0.5, 1.2, 8, 16);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xef476f,
      roughness: 0.5,
      emissive: 0x3d0a14,
      emissiveIntensity: 0.3,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 1.1;
    body.castShadow = true;
    group.add(body);

    const headGeo = new THREE.SphereGeometry(0.35, 16, 16);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xff8fa3 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 2.1;
    head.castShadow = true;
    group.add(head);

    const gunGeo = new THREE.BoxGeometry(0.15, 0.15, 0.6);
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const gun = new THREE.Mesh(gunGeo, gunMat);
    gun.position.set(0.4, 1.5, 0.5);
    group.add(gun);

    group.position.set(0, 0, -12);
    this.scene.add(group);

    this.enemy.mesh = group;
    this.enemy.body = body;
  }

  _createGun() {
    const gunGroup = new THREE.Group();

    const barrelGeo = new THREE.BoxGeometry(0.06, 0.06, 0.5);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0.2, -0.15, -0.5);
    gunGroup.add(barrel);

    const bodyGeo = new THREE.BoxGeometry(0.1, 0.15, 0.25);
    const body = new THREE.Mesh(bodyGeo, barrelMat);
    body.position.set(0.2, -0.2, -0.25);
    gunGroup.add(body);

    gunGroup.position.set(0.3, -0.25, -0.4);
    this.camera.add(gunGroup);
    this.gun = gunGroup;
  }

  _bindInput() {
    this.canvas.setAttribute("tabindex", "0");
    this.canvas.style.outline = "none";

    this._onKeyDown = (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      this.keys[e.code] = true;
    };
    this._onKeyUp = (e) => {
      this.keys[e.code] = false;
    };
    this._onBlur = () => {
      this.keys = {};
    };

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
    this.canvas.addEventListener("click", () => this.canvas.focus());
  }

  _isDown(code) {
    return !!this.keys[code];
  }

  _pickEnemyPatrolTarget() {
    const half = ARENA_SIZE / 2 - 3;
    this.enemy.patrolTarget.set(
      (Math.random() - 0.5) * half * 2,
      0,
      (Math.random() - 0.5) * half * 2
    );
    this.enemy.moveTimer = 2 + Math.random() * 3;
  }

  start() {
    this.running = true;
    this.clock.start();
    this.canvas.focus();
    this._animate();
    this._updateHUD();
  }

  _animate() {
    if (!this.running) return;
    requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (!this.gameOver) {
      this._updatePlayer(dt);
      this._updateEnemy(dt);
      this._updateBullets(dt);
    }
    this._updateGun(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updatePlayer(dt) {
    if (this._isDown("ArrowLeft")) this.player.angle += TURN_SPEED * dt;
    if (this._isDown("ArrowRight")) this.player.angle -= TURN_SPEED * dt;

    this.camera.rotation.set(0, this.player.angle, 0);

    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0) forward.normalize();

    const moveDir = new THREE.Vector3();
    if (this._isDown("ArrowUp")) moveDir.add(forward);
    if (this._isDown("ArrowDown")) moveDir.sub(forward);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      const delta = moveDir.multiplyScalar(PLAYER_SPEED * dt);
      const newPos = this.camera.position.clone().add(delta);
      newPos.y = 1.7;

      if (this._canMoveTo(newPos)) {
        this.camera.position.copy(newPos);
      } else {
        const tryX = this.camera.position.clone();
        tryX.x += delta.x;
        tryX.y = 1.7;
        const tryZ = this.camera.position.clone();
        tryZ.z += delta.z;
        tryZ.y = 1.7;
        if (this._canMoveTo(tryX)) this.camera.position.copy(tryX);
        else if (this._canMoveTo(tryZ)) this.camera.position.copy(tryZ);
      }
    }

    if (this._isDown("Space")) this._shoot(true);

    const distToEnemy = this.camera.position.distanceTo(this.enemy.mesh.position);
    if (distToEnemy < 2.5 && !this.gameOver) {
      this._damagePlayer(15 * dt);
    }
  }

  _canMoveTo(pos) {
    const half = ARENA_SIZE / 2 - 1;
    if (Math.abs(pos.x) > half || Math.abs(pos.z) > half) return false;

    const playerRadius = 0.5;
    for (const obs of this.obstacles) {
      const box = new THREE.Box3().setFromObject(obs);
      box.expandByScalar(0.3);
      const playerBox = new THREE.Box3(
        new THREE.Vector3(pos.x - playerRadius, 0, pos.z - playerRadius),
        new THREE.Vector3(pos.x + playerRadius, 2, pos.z + playerRadius)
      );
      if (box.intersectsBox(playerBox)) return false;
    }
    return true;
  }

  _shoot(fromPlayer) {
    const now = performance.now() / 1000;
    if (fromPlayer) {
      if (now - this.lastShot < FIRE_COOLDOWN) return;
      this.lastShot = now;
    } else {
      if (now - this.enemyLastShot < FIRE_COOLDOWN * 1.4) return;
      this.enemyLastShot = now;
    }

    const bulletGeo = new THREE.SphereGeometry(0.1, 8, 8);
    const bulletMat = new THREE.MeshStandardMaterial({
      color: fromPlayer ? 0x4cc9f0 : 0xff6b6b,
      emissive: fromPlayer ? 0x1a5276 : 0x6b1a1a,
      emissiveIntensity: 0.8,
    });
    const bullet = new THREE.Mesh(bulletGeo, bulletMat);

    let origin, direction;
    if (fromPlayer) {
      origin = this.camera.position.clone();
      direction = new THREE.Vector3();
      this.camera.getWorldDirection(direction);
      direction.y = 0;
      direction.normalize();
      origin.add(direction.clone().multiplyScalar(0.5));
      origin.y = 1.5;
      this._muzzleFlash();
    } else {
      origin = this.enemy.mesh.position.clone();
      origin.y = 1.5;
      direction = new THREE.Vector3(
        Math.sin(this.enemy.angle),
        0,
        Math.cos(this.enemy.angle)
      );
    }

    bullet.position.copy(origin);
    this.scene.add(bullet);

    this.bullets.push({
      mesh: bullet,
      direction,
      fromPlayer,
      life: 2,
    });
  }

  _muzzleFlash() {
    if (!this.gun) return;
    const flash = new THREE.PointLight(0xffaa00, 3, 3);
    flash.position.set(0.2, -0.15, -0.7);
    this.gun.add(flash);
    setTimeout(() => this.gun.remove(flash), 50);
  }

  _updateGun(dt) {
    if (!this.gun) return;
    const bob = Math.sin(performance.now() * 0.005) * 0.01;
    this.gun.position.y = -0.25 + bob;
    if (this._isDown("Space") && !this.gameOver) {
      this.gun.position.z = -0.35;
    } else {
      this.gun.position.z += (-0.4 - this.gun.position.z) * dt * 12;
    }
  }

  _updateEnemy(dt) {
    const enemyPos = this.enemy.mesh.position;
    const playerPos = this.camera.position;
    const toPlayer = playerPos.clone().sub(enemyPos);
    toPlayer.y = 0;
    const dist = toPlayer.length();

    const canSee = dist < 22 && !this._lineBlocked(enemyPos, playerPos);

    if (canSee) {
      this.enemy.state = "chase";
    } else if (this.enemy.state === "chase" && dist > 26) {
      this.enemy.state = "patrol";
      this._pickEnemyPatrolTarget();
    }

    let targetAngle;
    if (this.enemy.state === "chase") {
      targetAngle = Math.atan2(toPlayer.x, toPlayer.z);
      const speed = dist > 8 ? 7 : 4;
      const moveDir = toPlayer.clone().normalize();
      const newPos = enemyPos.clone().add(moveDir.multiplyScalar(speed * dt));
      if (this._canEnemyMoveTo(newPos)) {
        enemyPos.copy(newPos);
      }

      if (dist < 18) this._shoot(false);
    } else {
      const toPatrol = this.enemy.patrolTarget.clone().sub(enemyPos);
      toPatrol.y = 0;
      if (toPatrol.length() < 1.5) {
        this._pickEnemyPatrolTarget();
      } else {
        targetAngle = Math.atan2(toPatrol.x, toPatrol.z);
        const newPos = enemyPos
          .clone()
          .add(toPatrol.normalize().multiplyScalar(4 * dt));
        if (this._canEnemyMoveTo(newPos)) {
          enemyPos.copy(newPos);
        }
      }
      this.enemy.moveTimer -= dt;
      if (this.enemy.moveTimer <= 0) this._pickEnemyPatrolTarget();
    }

    if (targetAngle !== undefined) {
      let diff = targetAngle - this.enemy.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.enemy.angle += diff * Math.min(1, dt * 4);
    }

    this.enemy.mesh.rotation.y = this.enemy.angle;
  }

  _canEnemyMoveTo(pos) {
    const half = ARENA_SIZE / 2 - 1;
    if (Math.abs(pos.x) > half || Math.abs(pos.z) > half) return false;

    const r = 0.6;
    for (const obs of this.obstacles) {
      const box = new THREE.Box3().setFromObject(obs);
      box.expandByScalar(0.3);
      const eBox = new THREE.Box3(
        new THREE.Vector3(pos.x - r, 0, pos.z - r),
        new THREE.Vector3(pos.x + r, 2.5, pos.z + r)
      );
      if (box.intersectsBox(eBox)) return false;
    }
    return true;
  }

  _lineBlocked(from, to) {
    const dir = to.clone().sub(from).normalize();
    const dist = from.distanceTo(to);
    const raycaster = new THREE.Raycaster(from, dir, 0, dist);
    const hits = raycaster.intersectObjects(this.obstacles);
    return hits.length > 0;
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.add(b.direction.clone().multiplyScalar(BULLET_SPEED * dt));
      b.life -= dt;

      let hit = false;

      if (b.fromPlayer) {
        const enemyBox = new THREE.Box3().setFromObject(this.enemy.body);
        enemyBox.expandByScalar(0.3);
        if (enemyBox.containsPoint(b.mesh.position)) {
          this._damageEnemy(BULLET_DAMAGE);
          hit = true;
        }
      } else {
        const playerPos = this.camera.position;
        if (b.mesh.position.distanceTo(playerPos) < 1) {
          this._damagePlayer(BULLET_DAMAGE);
          hit = true;
        }
      }

      if (!hit) {
        for (const obs of this.obstacles) {
          const box = new THREE.Box3().setFromObject(obs);
          if (box.containsPoint(b.mesh.position)) {
            hit = true;
            break;
          }
        }
      }

      const half = ARENA_SIZE / 2;
      if (
        Math.abs(b.mesh.position.x) > half ||
        Math.abs(b.mesh.position.z) > half
      ) {
        hit = true;
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bullets.splice(i, 1);
      }
    }
  }

  _damageEnemy(amount) {
    this.enemy.hp = Math.max(0, this.enemy.hp - amount);
    this._flashEnemy();
    this._updateHUD();

    if (this.enemy.hp <= 0) {
      this._endGame(true);
    }
  }

  _damagePlayer(amount) {
    this.player.hp = Math.max(0, this.player.hp - amount);
    this._updateHUD();
    this._flashScreen();

    if (this.player.hp <= 0) {
      this._endGame(false);
    }
  }

  _flashEnemy() {
    const mat = this.enemy.body.material;
    const orig = mat.emissive.getHex();
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 1;
    setTimeout(() => {
      mat.emissive.setHex(orig);
      mat.emissiveIntensity = 0.3;
    }, 80);
  }

  _flashScreen() {
    const msg = document.getElementById("message");
    msg.style.color = "#ef476f";
    msg.textContent = "Hit!";
    setTimeout(() => {
      if (!this.gameOver) msg.textContent = "";
    }, 300);
  }

  _endGame(won) {
    this.gameOver = true;
    this.score = won ? 1 : 0;
    const msg = document.getElementById("message");
    msg.style.color = won ? "#06d6a0" : "#ef476f";
    msg.textContent = won
      ? "Victory! Press START to play again."
      : "Defeated! Press START to try again.";

    if (won) {
      this.enemy.mesh.visible = false;
    }

    document.getElementById("start-screen").classList.remove("hidden");
    document.querySelector("#start-screen p").textContent = won
      ? "You destroyed the opponent!"
      : "The opponent got you. Try again!";
    document.getElementById("start-btn").textContent = "PLAY AGAIN";
  }

  _updateHUD() {
    document.getElementById("player-hp").style.width = `${this.player.hp}%`;
    document.getElementById("enemy-hp").style.width = `${this.enemy.hp}%`;
    document.getElementById("score").textContent = String(this.score);
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.running = false;
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("blur", this._onBlur);
    this.renderer.dispose();
  }
}
