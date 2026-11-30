import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface Avatar3DProps {
  isSpeaking: boolean;
  isListening?: boolean;
  emotion?: 'happy' | 'curious' | 'encouraging';
}

/**
 * Professora virtual 3D animada em tempo real com Three.js (WebGL).
 * Esqueleto hierárquico: quadril → tronco → tórax → pescoço → cabeça,
 * com braços, pernas, cabelo e rosto articulados.
 * Animações: respiração, transferência de peso, balanço de quadril,
 * olhar, piscar, sobrancelhas, aceno ao ouvir, gestos de mão e lip-sync.
 */
export const Avatar3D: React.FC<Avatar3DProps> = ({
  isSpeaking,
  isListening = false,
  emotion = 'happy',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const isListeningRef = useRef(isListening);
  const emotionRef = useRef(emotion);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);
  useEffect(() => {
    emotionRef.current = emotion;
  }, [emotion]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    /* ------------------------------- CENA ---------------------------------- */
    const scene = new THREE.Scene();
    // Altura do quadril calculada para que a sola dos pés fique em y = 0
    const HIP_HEIGHT = 1.135;
    const FOV = 30;
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    /* ---------------------------- ILUMINAÇÃO ------------------------------- */
    scene.add(new THREE.AmbientLight(0xffe9dc, 0.7));

    const keyLight = new THREE.DirectionalLight(0xfff3e6, 2.2);
    keyLight.position.set(1.8, 3.4, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffd6ab, 0.8);
    fillLight.position.set(-2.6, 1.7, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xff86a0, 1.4);
    rimLight.position.set(-1.4, 2.6, -2.8);
    scene.add(rimLight);

    const rimLight2 = new THREE.DirectionalLight(0xffc266, 0.9);
    rimLight2.position.set(2.2, 1.5, -2.6);
    scene.add(rimLight2);

    /* ----------------------------- MATERIAIS ------------------------------- */
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a179, roughness: 0.58, metalness: 0.0 });
    const skinDark = new THREE.MeshStandardMaterial({ color: 0xcf9469, roughness: 0.62, metalness: 0.0 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x241610, roughness: 0.36, metalness: 0.18 });
    const hairLight = new THREE.MeshStandardMaterial({ color: 0x36211a, roughness: 0.3, metalness: 0.22 });
    const dress = new THREE.MeshStandardMaterial({
      color: 0x7b0f23,
      roughness: 0.24,
      metalness: 0.38,
      side: THREE.DoubleSide,
    });
    const dressDark = new THREE.MeshStandardMaterial({ color: 0x580a19, roughness: 0.32, metalness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8b45f, roughness: 0.18, metalness: 0.95 });
    const lips = new THREE.MeshStandardMaterial({ color: 0xa63a4c, roughness: 0.3 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfbf7f1, roughness: 0.12 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x4d2c17, roughness: 0.18 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0705 });
    const lashMat = new THREE.MeshStandardMaterial({ color: 0x140d0a, roughness: 0.5 });
    const mouthInnerMat = new THREE.MeshBasicMaterial({ color: 0x3a0910 });

    /* ---------------------------- PERSONAGEM ------------------------------- */
    const character = new THREE.Group();
    scene.add(character);

    const hips = new THREE.Group();
    hips.position.y = HIP_HEIGHT;
    character.add(hips);

    // Quadril + saia curta
    const hipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.19, 28, 22), dressDark);
    hipMesh.scale.set(1.14, 0.7, 0.94);
    hips.add(hipMesh);

    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.3, 0.5, 32, 1, true), dress);
    skirt.position.y = -0.16;
    hips.add(skirt);

    /* -------------------------------- PERNAS -------------------------------- */
    const buildLeg = (side: 1 | -1) => {
      const thighPivot = new THREE.Group();
      thighPivot.position.set(side * 0.108, -0.05, 0);
      hips.add(thighPivot);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.42, 6, 14), skin);
      thigh.position.y = -0.29;
      thighPivot.add(thigh);

      const calfPivot = new THREE.Group();
      calfPivot.position.y = -0.6;
      thighPivot.add(calfPivot);

      const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.38, 6, 14), skin);
      calf.position.y = -0.25;
      calfPivot.add(calf);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.055, 0.23), gold);
      foot.position.set(0, -0.47, 0.055);
      calfPivot.add(foot);

      return { thighPivot, calfPivot };
    };
    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    /* --------------------------------- TÓRAX --------------------------------- */
    const torso = new THREE.Group();
    torso.position.y = 0.05;
    hips.add(torso);

    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.15, 0.28, 32), dress);
    waist.position.y = 0.14;
    torso.add(waist);

    const chest = new THREE.Group();
    chest.position.y = 0.3;
    torso.add(chest);

    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.158, 0.3, 32), dress);
    rib.position.y = 0.1;
    chest.add(rib);

    // Colo exposto pelo decote
    const decolletage = new THREE.Mesh(new THREE.SphereGeometry(0.176, 28, 22), skin);
    decolletage.scale.set(1.02, 0.62, 0.88);
    decolletage.position.set(0, 0.235, 0.028);
    chest.add(decolletage);

    // Busto
    const bustGeo = new THREE.SphereGeometry(0.126, 28, 22);
    bustGeo.scale(1.0, 0.95, 1.1);
    const bustL = new THREE.Mesh(bustGeo, dress);
    bustL.position.set(-0.108, 0.175, 0.086);
    chest.add(bustL);
    const bustR = new THREE.Mesh(bustGeo, dress);
    bustR.position.set(0.108, 0.175, 0.086);
    chest.add(bustR);

    // Alças do vestido
    const strapGeo = new THREE.TorusGeometry(0.088, 0.011, 6, 18, Math.PI * 0.8);
    const strapL = new THREE.Mesh(strapGeo, dressDark);
    strapL.position.set(-0.1, 0.3, 0.02);
    strapL.rotation.set(0.4, 0, 0.3);
    chest.add(strapL);
    const strapR = new THREE.Mesh(strapGeo, dressDark);
    strapR.position.set(0.1, 0.3, 0.02);
    strapR.rotation.set(0.4, 0, -0.3);
    chest.add(strapR);

    /* --------------------------------- BRAÇOS -------------------------------- */
    const buildArm = (side: 1 | -1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.2, 0.25, 0);
      shoulder.rotation.z = side * 0.1;
      chest.add(shoulder);

      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.3, 6, 14), skin);
      upperArm.position.y = -0.2;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.4;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.047, 0.27, 6, 14), skin);
      forearm.position.y = -0.18;
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.y = -0.36;
      elbow.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 14), skinDark);
      palm.scale.set(0.86, 1.18, 0.56);
      hand.add(palm);

      return { shoulder, elbow, hand };
    };
    const armL = buildArm(-1);
    const armR = buildArm(1);

    const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 20), gold);
    bracelet.rotation.x = Math.PI / 2;
    bracelet.position.y = -0.32;
    armL.elbow.add(bracelet);

    /* ---------------------------- PESCOÇO / CABEÇA --------------------------- */
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.31, 0);
    chest.add(neckPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.08, 0.17, 20), skin);
    neck.position.y = 0.05;
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.15, 0.004);
    neckPivot.add(headPivot);

    const head = new THREE.Group();
    head.position.y = 0.118;
    head.scale.setScalar(0.62);
    headPivot.add(head);

    // Crânio (elipsoide) — base para posicionar os traços faciais na superfície
    const HR = { x: 0.94 * 0.3, y: 1.05 * 0.3, z: 0.96 * 0.3 };
    const surfaceZ = (x: number, y: number) => {
      const v = 1 - (x / HR.x) ** 2 - (y / HR.y) ** 2;
      return HR.z * Math.sqrt(Math.max(0.02, v));
    };

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 40, 32), skin);
    skull.scale.set(0.94, 1.05, 0.96);
    head.add(skull);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.21, 28, 24), skin);
    jaw.scale.set(1.0, 0.8, 0.94);
    jaw.position.set(0, -0.11, 0.028);
    head.add(jaw);

    /* -------------------------------- OLHOS ---------------------------------- */
    const buildEye = (x: number) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(x, 0.025, surfaceZ(x, 0.025) - 0.015);
      head.add(eyeGroup);

      const ball = new THREE.Group();
      eyeGroup.add(ball);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 20), scleraMat);
      sclera.scale.set(1.18, 0.88, 0.44);
      ball.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 18), irisMat);
      iris.scale.set(1, 1, 0.32);
      iris.position.z = 0.019;
      ball.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 14), pupilMat);
      pupil.scale.set(1, 1, 0.32);
      pupil.position.z = 0.027;
      ball.add(pupil);

      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.position.set(0.01, 0.011, 0.032);
      ball.add(shine);

      const lash = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0072, 6, 18, Math.PI * 0.95), lashMat);
      lash.position.set(0, 0.006, 0.018);
      lash.rotation.z = 0.05;
      eyeGroup.add(lash);

      return { eyeGroup, ball, iris };
    };
    const eyeL = buildEye(-0.107);
    const eyeR = buildEye(0.107);

    // Sobrancelhas
    const browGeo = new THREE.BoxGeometry(0.084, 0.012, 0.016);
    const browY = 0.113;
    const browL = new THREE.Mesh(browGeo, hair);
    browL.position.set(-0.107, browY, surfaceZ(-0.107, browY) + 0.004);
    browL.rotation.z = 0.1;
    head.add(browL);
    const browR = new THREE.Mesh(browGeo, hair);
    browR.position.set(0.107, browY, surfaceZ(0.107, browY) + 0.004);
    browR.rotation.z = -0.1;
    head.add(browR);

    // Nariz
    const noseY = -0.032;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 14), skinDark);
    nose.position.set(0, noseY, surfaceZ(0, noseY) + 0.008);
    nose.rotation.x = Math.PI * 0.47;
    head.add(nose);

    /* --------------------------------- BOCA ---------------------------------- */
    const mouthY = -0.13;
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, mouthY, surfaceZ(0, mouthY) - 0.004);
    head.add(mouthGroup);

    const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 16), mouthInnerMat);
    cavity.scale.set(1.2, 0.16, 0.34);
    mouthGroup.add(cavity);

    const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.0125, 8, 22, Math.PI), lips);
    upperLip.position.y = 0.004;
    mouthGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.0135, 8, 22, Math.PI), lips);
    lowerLip.rotation.z = Math.PI;
    lowerLip.position.y = -0.014;
    mouthGroup.add(lowerLip);

    /* -------------------------------- CABELO --------------------------------- */
    const hairGroup = new THREE.Group();
    head.add(hairGroup);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.312, 36, 28, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hair
    );
    cap.scale.set(0.99, 1.06, 1.02);
    cap.position.set(0, 0.01, -0.01);
    hairGroup.add(cap);

    const topVolume = new THREE.Mesh(new THREE.SphereGeometry(0.24, 28, 22), hairLight);
    topVolume.position.set(0, 0.15, -0.055);
    topVolume.scale.set(0.92, 0.62, 0.94);
    hairGroup.add(topVolume);

    const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.78, 8, 22), hair);
    backHair.scale.set(1.15, 1, 0.72);
    backHair.position.set(0, -0.45, -0.15);
    hairGroup.add(backHair);

    const strandGeo = new THREE.CapsuleGeometry(0.05, 0.66, 6, 14);
    const strandL = new THREE.Mesh(strandGeo, hair);
    strandL.position.set(-0.25, -0.2, 0.05);
    strandL.rotation.z = 0.05;
    hairGroup.add(strandL);
    const strandR = new THREE.Mesh(strandGeo, hair);
    strandR.position.set(0.25, -0.2, 0.05);
    strandR.rotation.z = -0.05;
    hairGroup.add(strandR);

    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), hair);
    fringe.scale.set(1.06, 0.4, 0.72);
    fringe.position.set(0.05, 0.19, 0.16);
    fringe.rotation.z = -0.26;
    hairGroup.add(fringe);

    // Brincos dourados
    const earringGeo = new THREE.TorusGeometry(0.026, 0.006, 6, 16);
    const earringL = new THREE.Mesh(earringGeo, gold);
    earringL.position.set(-0.262, -0.05, 0.028);
    earringL.rotation.y = Math.PI / 2;
    head.add(earringL);
    const earringR = new THREE.Mesh(earringGeo, gold);
    earringR.position.set(0.262, -0.05, 0.028);
    earringR.rotation.y = Math.PI / 2;
    head.add(earringR);

    // Colar
    const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 24), gold);
    necklace.rotation.x = Math.PI / 2.35;
    necklace.position.set(0, 0.235, 0.09);
    chest.add(necklace);

    /* --------------------------- BOKEH DE FUNDO ------------------------------ */
    const bokehColors = [0xffb46b, 0xff8aa0, 0xffd79a, 0xff6f8a];
    for (let i = 0; i < 16; i++) {
      const r = 0.03 + Math.random() * 0.055;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(r, 10, 10),
        new THREE.MeshBasicMaterial({
          color: bokehColors[i % bokehColors.length],
          transparent: true,
          opacity: 0.1 + Math.random() * 0.16,
        })
      );
      orb.position.set((Math.random() - 0.5) * 3.6, 1.35 + (Math.random() - 0.2) * 1.9, -1.7 - Math.random() * 1.5);
      scene.add(orb);
    }

    /* ------------------------- ENQUADRAMENTO AUTOMÁTICO ---------------------- */
    const frameCamera = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;

      const box = new THREE.Box3().setFromObject(character);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      const vFov = (FOV * Math.PI) / 180;
      const margin = 1.03;
      const distV = (size.y * margin) / 2 / Math.tan(vFov / 2);
      const distH = (size.x * margin) / 2 / (Math.tan(vFov / 2) * camera.aspect);
      const dist = Math.max(distV, distH) + size.z / 2;

      camera.position.set(0, center.y + size.y * 0.02, dist);
      camera.lookAt(0, center.y + size.y * 0.02, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    frameCamera();

    /* -------------------------------- ANIMAÇÃO ------------------------------- */
    const clock = new THREE.Clock();
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

    const st = {
      blinkAt: 1.6 + Math.random() * 2.2,
      blinkPhase: -1,
      gaze: new THREE.Vector2(0, 0),
      gazeTarget: new THREE.Vector2(0, 0),
      nextGaze: 1,
      mouth: 0,
      brow: 0,
      browTarget: 0,
      nextBrow: 2.4,
      nodPhase: -1,
      nextNod: 2.6,
      gesture: 0,
    };

    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const speaking = isSpeakingRef.current;
      const listening = isListeningRef.current;
      const mood = emotionRef.current;

      // Respiração
      const breath = Math.sin(t * 1.35);
      chest.scale.set(1 + breath * 0.014, 1 + breath * 0.01, 1 + breath * 0.016);
      chest.position.y = 0.3 + breath * 0.005;

      // Transferência de peso
      const sway = Math.sin(t * 0.6);
      hips.rotation.z = sway * 0.026;
      hips.position.x = sway * 0.012;
      torso.rotation.z = -sway * 0.014;
      torso.rotation.y = Math.sin(t * 0.45) * 0.03;
      legL.thighPivot.rotation.z = -sway * 0.01;
      legR.thighPivot.rotation.z = -sway * 0.01;

      // Piscar
      if (st.blinkPhase < 0 && t > st.blinkAt) st.blinkPhase = 0;
      let lid = 0;
      if (st.blinkPhase >= 0) {
        st.blinkPhase += 0.17;
        lid = Math.sin(Math.min(Math.PI, st.blinkPhase));
        if (st.blinkPhase >= Math.PI) {
          st.blinkPhase = -1;
          st.blinkAt = t + 1.7 + Math.random() * 3.2;
          lid = 0;
        }
      }
      const eyeOpen = Math.max(0.1, 1 - lid * 0.94);

      // Olhar
      if (t > st.nextGaze) {
        st.nextGaze = t + 1.2 + Math.random() * 2.4;
        const amp = speaking ? 0.18 : 0.85;
        st.gazeTarget.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * (speaking ? 0.3 : 0.5));
      }
      st.gaze.x = lerp(st.gaze.x, st.gazeTarget.x, 0.055);
      st.gaze.y = lerp(st.gaze.y, st.gazeTarget.y, 0.055);

      [eyeL, eyeR].forEach((eye) => {
        eye.ball.scale.y = eyeOpen;
        eye.iris.position.x = st.gaze.x * 0.013;
        eye.iris.position.y = 0.0 + st.gaze.y * 0.009;
        eye.eyeGroup.rotation.y = st.gaze.x * 0.14;
        eye.eyeGroup.rotation.x = st.gaze.y * 0.1;
      });

      // Cabeça: olha para a câmera, reage e faz micro-acenos
      const yawTarget =
        Math.sin(t * (speaking ? 1.9 : 0.55)) * (speaking ? 0.085 : 0.045) + st.gaze.x * 0.24;
      const pitchTarget =
        Math.sin(t * 0.85) * 0.022 +
        (speaking ? Math.sin(t * 2.6) * 0.03 : 0) +
        (listening ? 0.045 : 0);
      headPivot.rotation.y = lerp(headPivot.rotation.y, yawTarget, 0.09);
      headPivot.rotation.x = lerp(headPivot.rotation.x, pitchTarget, 0.09);
      headPivot.rotation.z = lerp(headPivot.rotation.z, -sway * 0.03 + Math.sin(t * 0.9) * 0.01, 0.06);

      // Aceno de concordância ao ouvir
      if (listening) {
        if (st.nodPhase < 0 && t > st.nextNod) st.nodPhase = 0;
        if (st.nodPhase >= 0) {
          st.nodPhase += 0.055;
          headPivot.rotation.x += Math.sin(st.nodPhase * 1.6) * 0.1;
          if (st.nodPhase > Math.PI) {
            st.nodPhase = -1;
            st.nextNod = t + 2.2 + Math.random() * 2.8;
          }
        }
      }

      // Sobrancelhas / expressões
      if (t > st.nextBrow) {
        st.nextBrow = t + 2.2 + Math.random() * 3;
        st.browTarget = (Math.random() - 0.4) * 0.016;
      }
      st.brow = lerp(st.brow, st.browTarget, 0.05);
      const moodLift = mood === 'curious' ? 0.016 : 0;
      browL.position.y = browY + st.brow + moodLift;
      browR.position.y = browY + st.brow + moodLift;
      browL.rotation.z = 0.1 + (mood === 'curious' ? 0.1 : 0);
      browR.rotation.z = -0.1 - (mood === 'curious' ? 0.1 : 0);

      // Lip-sync
      let targetMouth = 0;
      if (speaking) {
        const wave = Math.sin(t * 13.1) * 0.55 + Math.sin(t * 19.3) * 0.3 + Math.sin(t * 7.7) * 0.15;
        const gate = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.6));
        targetMouth = Math.min(1, Math.max(0.06, Math.abs(wave) * gate * 1.6));
      }
      st.mouth = lerp(st.mouth, targetMouth, speaking ? 0.45 : 0.18);
      cavity.scale.y = 0.16 + st.mouth * 1.3;
      cavity.scale.x = 1.2 - st.mouth * 0.1;
      lowerLip.position.y = -0.014 - st.mouth * 0.05;
      upperLip.position.y = 0.004 + st.mouth * 0.007;
      mouthGroup.scale.x = 1 + st.mouth * 0.1;

      // Gestos de braço/ombro
      const gestureAmp = speaking ? 0.1 : 0.028;
      st.gesture = lerp(st.gesture, speaking ? 1 : 0.25, 0.05);
      const g = Math.sin(t * 1.7) * gestureAmp * st.gesture;
      armL.shoulder.rotation.z = -0.1 - Math.abs(g) * 0.4;
      armR.shoulder.rotation.z = 0.1 + Math.abs(g) * 0.4;
      armL.shoulder.rotation.x = Math.sin(t * 0.8) * 0.03;
      armR.shoulder.rotation.x = Math.sin(t * 0.8 + 1.1) * 0.03;
      armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, -0.14 + Math.max(0, Math.sin(t * 1.6)) * 0.32 * st.gesture, 0.06);
      armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, -0.14 + Math.max(0, Math.sin(t * 1.6 + 1.4)) * 0.28 * st.gesture, 0.06);
      armL.hand.rotation.z = Math.sin(t * 1.1) * 0.1;
      armR.hand.rotation.z = -Math.sin(t * 1.1 + 0.7) * 0.1;

      // Cabelo com inércia
      hairGroup.rotation.z = -headPivot.rotation.y * 0.14;
      hairGroup.rotation.x = Math.sin(t * 1.1) * 0.01;

      // Colar acompanha a respiração
      necklace.rotation.x = Math.PI / 2.35 + breath * 0.02;

      renderer.render(scene, camera);
    };

    animate();

    const resizeObserver = new ResizeObserver(() => frameCamera());
    resizeObserver.observe(container);
    window.addEventListener('resize', frameCamera);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', frameCamera);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#4a1220_0%,#2a0b1a_45%,#0b0710_100%)]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Vinheta de câmera para clima de videochamada */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_40%,rgba(3,7,18,0.7)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/85 to-transparent" />
    </div>
  );
};
