import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SEATS, SECTIONS } from './data.js';

const BOOKED = new THREE.Color(0x2b2b38);
const SELECTED = new THREE.Color(0xffd166);
const WHITE = new THREE.Color(0xffffff);
const STAGE_LOOK = new THREE.Vector3(0, 3, -6);
const OVERVIEW_POS = new THREE.Vector3(0, 46, 112);
const OVERVIEW_TARGET = new THREE.Vector3(0, 4, 30);
const OVERVIEW_FOV = 45;
const SEAT_FOV = 66;
const EYE_HEIGHT = 1.2;
const SELECT_LIFT = 0.35;

// reusable temporaries
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _o = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _one = new THREE.Vector3(1, 1, 1);

export class SeatMap {
  constructor(container, {
    onSeatClick,
    onSeatHover = () => {},
    onModeChange = () => {},
    booked = new Set(),
    selected = new Set(),
  }) {
    this.container = container;
    this.onSeatClick = onSeatClick;
    this.onSeatHover = onSeatHover;
    this.onModeChange = onModeChange;
    this.booked = booked;
    this.selected = selected;

    this.hovered = null;   // seat index
    this.mode = 'overview'; // 'overview' | 'seat'
    this.anim = null;
    this.yaw = 0;
    this.pitch = 0;
    this.downAt = null;
    this.lastPointer = null;

    this.indexOf = new Map();
    SEATS.forEach((s, i) => this.indexOf.set(s.id, i));
    this.seatColor = SEATS.map((s) => new THREE.Color(s.section.color));
    this.hoverColor = this.seatColor.map((c) => c.clone().lerp(WHITE, 0.5));

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.canvas = this.renderer.domElement;
    this.canvas.style.cursor = 'grab';
    container.appendChild(this.canvas);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07070d);
    this.scene.fog = new THREE.Fog(0x07070d, 160, 420);

    this.camera = new THREE.PerspectiveCamera(OVERVIEW_FOV, 1, 0.1, 800);
    this.camera.position.copy(OVERVIEW_POS);

    // Overview orbit controls
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(OVERVIEW_TARGET);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 25;
    this.controls.maxDistance = 170;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.update();

    this.buildEnvironment();
    this.buildSeats();
    this.setState(this.booked, this.selected);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();

    this.onResize = () => this.resize();
    this.onDown = (e) => {
      this.downAt = { x: e.clientX, y: e.clientY };
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };
    this.onMove = (e) => this.handleMove(e);
    this.onUp = (e) => this.handleUp(e);
    this.onLeave = () => this.setHoverIndex(null);
    this.onWheel = (e) => {
      if (this.mode !== 'seat' || this.anim) return;
      e.preventDefault();
      this.camera.fov = THREE.MathUtils.clamp(this.camera.fov + e.deltaY * 0.03, 30, 90);
      this.camera.updateProjectionMatrix();
    };

    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointerleave', this.onLeave);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  /* ---------- Scene construction ---------- */

  buildEnvironment() {
    // Stage
    const stage = new THREE.Mesh(
      new THREE.BoxGeometry(22, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x15152b, roughness: 0.5, metalness: 0.4 })
    );
    stage.position.set(0, 0.7, -5);
    this.scene.add(stage);

    // Glowing lip of the stage
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(22.2, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xff3d7f })
    );
    lip.position.set(0, 1.42, -2);
    this.scene.add(lip);

    // LED backdrop (color cycles over time)
    this.screenMat = new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: 0xff3d7f, emissiveIntensity: 0.9, roughness: 0.3,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), this.screenMat);
    screen.position.set(0, 7, -8.4);
    this.scene.add(screen);

    // Floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(300, 64),
      new THREE.MeshStandardMaterial({ color: 0x0c0c16, roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Glowing rails in front of each block of seats, and along each side section
    for (const sec of SECTIONS) {
      if (sec.type === 'block') {
        const width = (sec.seats - 1) * sec.spacing + 1.6;
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.12, 0.12),
          new THREE.MeshBasicMaterial({ color: sec.color })
        );
        rail.position.set(0, sec.yBase + 0.35, sec.zStart - 0.9);
        this.scene.add(rail);
      } else {
        const len = (sec.seats - 1) * sec.spacing + 1.6;
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.12, len),
          new THREE.MeshBasicMaterial({ color: sec.color })
        );
        rail.position.set(
          sec.side * (sec.xStart - 0.9),
          sec.yBase + 0.35,
          sec.zStart + ((sec.seats - 1) * sec.spacing) / 2
        );
        this.scene.add(rail);
      }
    }

    // Lights
    this.scene.add(new THREE.AmbientLight(0x6060a0, 0.6));
    this.scene.add(new THREE.HemisphereLight(0x8080ff, 0x101020, 0.6));
    const makeSpot = (color, x) => {
      const spot = new THREE.SpotLight(color, 9000, 0, 0.5, 0.5, 2);
      spot.position.set(x, 45, 40);
      spot.target.position.set(0, 2, 20);
      this.scene.add(spot, spot.target);
      return spot;
    };
    this.spots = [makeSpot(0xff3d7f, -22), makeSpot(0x3dd6ff, 22)];

    // Starfield
    const starPositions = [];
    for (let i = 0; i < 500; i++) {
      starPositions.push(
        (Math.random() - 0.5) * 300,
        20 + Math.random() * 150,
        -150 - Math.random() * 100
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.scene.add(new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, transparent: true, opacity: 0.7 })
    ));
  }

  buildSeats() {
    const N = SEATS.length;
    const baseGeo = new THREE.BoxGeometry(0.8, 0.45, 0.8);
    const backGeo = new THREE.BoxGeometry(0.8, 0.9, 0.14);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.05 });

    this.baseMesh = new THREE.InstancedMesh(baseGeo, seatMat, N);
    this.backMesh = new THREE.InstancedMesh(backGeo, seatMat, N);
    this.baseMesh.frustumCulled = false;
    this.backMesh.frustumCulled = false;
    this.scene.add(this.baseMesh, this.backMesh);

    // Create per-instance color buffers up front
    for (let i = 0; i < N; i++) {
      this.baseMesh.setColorAt(i, WHITE);
      this.backMesh.setColorAt(i, WHITE);
    }
  }

  // Position a seat's cushion and backrest instances
  writeMatrices(i, lift) {
    const seat = SEATS[i];
    _e.set(0, seat.yaw, 0);
    _q.setFromEuler(_e);
    _p.set(seat.pos[0], seat.pos[1] + lift, seat.pos[2]);

    _o.set(0, 0.225, 0).applyQuaternion(_q).add(_p);
    this.baseMesh.setMatrixAt(i, _m.compose(_o, _q, _one));

    // Backrest sits behind the sitter (sitter faces -z)
    _o.set(0, 0.675, 0.37).applyQuaternion(_q).add(_p);
    this.backMesh.setMatrixAt(i, _m.compose(_o, _q, _one));
  }

  paintSeat(i) {
    const id = SEATS[i].id;
    let c;
    if (this.booked.has(id)) c = BOOKED;
    else if (this.selected.has(id)) c = SELECTED;
    else c = this.hovered === i ? this.hoverColor[i] : this.seatColor[i];
    this.baseMesh.setColorAt(i, c);
    this.backMesh.setColorAt(i, c);
  }

  commit() {
    this.baseMesh.instanceMatrix.needsUpdate = true;
    this.backMesh.instanceMatrix.needsUpdate = true;
    this.baseMesh.instanceColor.needsUpdate = true;
    this.backMesh.instanceColor.needsUpdate = true;
  }

  /** Update booked / selected seats and repaint. */
  setState(booked, selected) {
    this.booked = booked;
    this.selected = selected;
    for (let i = 0; i < SEATS.length; i++) {
      this.writeMatrices(i, this.selected.has(SEATS[i].id) ? SELECT_LIFT : 0);
      this.paintSeat(i);
    }
    this.commit();
  }

  setHoverIndex(idx) {
    if (idx === this.hovered) return;
    const prev = this.hovered;
    this.hovered = idx;
    if (prev !== null) this.paintSeat(prev);
    if (idx !== null) this.paintSeat(idx);
    this.baseMesh.instanceColor.needsUpdate = true;
    this.backMesh.instanceColor.needsUpdate = true;
  }

  /* ---------- Picking & input ---------- */

  pickIndex(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([this.baseMesh, this.backMesh], false)[0];
    return hit ? hit.instanceId : null;
  }

  handleMove(e) {
    // Seat view: drag to look around
    if (this.mode === 'seat' && !this.anim && (e.buttons & 1) && this.lastPointer) {
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.yaw -= dx * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -0.9, 0.6);
      this.applyRotation();
      return;
    }

    // Overview: hover highlight and tooltip
    if (this.mode !== 'overview' || this.anim) {
      this.setHoverIndex(null);
      return;
    }
    const idx = this.pickIndex(e);
    this.setHoverIndex(idx);
    this.canvas.style.cursor = idx === null ? 'grab' : 'pointer';
    this.onSeatHover(idx === null ? null : SEATS[idx].id, e.clientX, e.clientY);
  }

  handleUp(e) {
    const down = this.downAt;
    this.downAt = null;
    if (!down || this.mode !== 'overview' || this.anim) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // was a drag
    const idx = this.pickIndex(e);
    if (idx !== null) this.onSeatClick(SEATS[idx].id);
  }

  /* ---------- Camera: overview and seat view ---------- */

  applyRotation() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  lookPoint() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return this.camera.position.clone().addScaledVector(dir, 20);
  }

  flyTo({ pos, look, fov, mode, yaw = 0, pitch = 0 }) {
    this.controls.enabled = false;
    this.anim = {
      start: performance.now(),
      dur: 1200,
      fromPos: this.camera.position.clone(),
      toPos: pos.clone(),
      fromLook: this.lookPoint(),
      toLook: look.clone(),
      fromFov: this.camera.fov,
      toFov: fov,
      mode,
      yaw,
      pitch,
    };
  }

  /** Move the camera to sit in the given seat and look at the stage. */
  viewFromSeat(id) {
    const i = this.indexOf.get(id);
    if (i === undefined) return;
    const s = SEATS[i];
    const eye = new THREE.Vector3(s.pos[0], s.pos[1] + EYE_HEIGHT, s.pos[2]);
    const dir = STAGE_LOOK.clone().sub(eye);
    const yaw = Math.atan2(-dir.x, -dir.z);
    const pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    this.flyTo({ pos: eye, look: STAGE_LOOK, fov: SEAT_FOV, mode: 'seat', yaw, pitch });
  }

  /** Return to the full-venue overview. */
  resetView() {
    this.flyTo({ pos: OVERVIEW_POS, look: OVERVIEW_TARGET, fov: OVERVIEW_FOV, mode: 'overview' });
  }

  stepAnim(now) {
    const a = this.anim;
    const k = Math.min(1, (now - a.start) / a.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

    this.camera.position.lerpVectors(a.fromPos, a.toPos, e);
    this.camera.fov = a.fromFov + (a.toFov - a.fromFov) * e;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(new THREE.Vector3().lerpVectors(a.fromLook, a.toLook, e));

    if (k >= 1) {
      this.anim = null;
      this.mode = a.mode;
      if (a.mode === 'seat') {
        this.yaw = a.yaw;
        this.pitch = a.pitch;
        this.applyRotation();
      } else {
        this.controls.target.copy(a.toLook);
        this.controls.enabled = true;
        this.controls.update();
      }
      this.onModeChange(this.mode);
    }
  }

  /* ---------- Loop & lifecycle ---------- */

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  tick() {
    const t = this.clock.getElapsedTime();
    this.spots[0].target.position.x = Math.sin(t * 0.5) * 18;
    this.spots[1].target.position.x = Math.cos(t * 0.5) * 18;
    this.screenMat.emissive.setHSL((t * 0.04) % 1, 1, 0.5);

    if (this.anim) this.stepAnim(performance.now());
    else if (this.mode === 'overview') this.controls.update();

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
