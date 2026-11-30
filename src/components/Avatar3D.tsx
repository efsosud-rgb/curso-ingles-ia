import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface Avatar3DProps {
  isSpeaking: boolean;
  isListening?: boolean;
  /** Texto em inglês que está sendo falado — usado para o lip-sync por fonemas */
  speechText?: string;
  emotion?: 'happy' | 'curious' | 'encouraging';
}

/* -------------------------------------------------------------------------- */
/*  Lip-sync: converte texto em uma sequência de visemes (bocas) com duração   */
/* -------------------------------------------------------------------------- */
const VISEMES = ['viseme_aa', 'viseme_E', 'viseme_I', 'viseme_O', 'viseme_U', 'viseme_PP', 'viseme_FF', 'viseme_DD', 'viseme_kk', 'viseme_SS', 'viseme_nn', 'viseme_RR', 'viseme_TH', 'viseme_CH'] as const;

const phonemeToViseme = (ch: string, next: string): string => {
  if ('a'.includes(ch)) return 'viseme_aa';
  if ('e'.includes(ch)) return 'viseme_E';
  if ('i'.includes(ch) || ch === 'y') return 'viseme_I';
  if ('o'.includes(ch)) return 'viseme_O';
  if ('u'.includes(ch)) return 'viseme_U';
  if (ch === 'b' || ch === 'p') return 'viseme_PP';
  if (ch === 'f' || ch === 'v') return 'viseme_FF';
  if (ch === 'd' || ch === 't' || next === 'h') return 'viseme_DD';
  if (ch === 'k' || ch === 'g' || ch === 'c' || ch === 'q' || ch === 'x') return 'viseme_kk';
  if (ch === 's' || ch === 'z' || ch === 'j') return 'viseme_SS';
  if (ch === 'n' || ch === 'm' || ch === 'l') return 'viseme_nn';
  if (ch === 'r' || ch === 'w') return 'viseme_RR';
  if (ch === 'h') return 'viseme_aa';
  return 'viseme_aa';
};

interface VisemeStep {
  viseme: string;
  duration: number;
}

const buildVisemeTimeline = (text: string): VisemeStep[] => {
  const steps: VisemeStep[] = [];
  const words = text.toLowerCase().replace(/[^a-z\s']/g, ' ').split(/\s+/).filter(Boolean);
  words.forEach((word) => {
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (ch === "'") continue;
      const duration = 0.055 + (['a', 'o', 'e'].includes(ch) ? 0.03 : 0) + Math.random() * 0.03;
      steps.push({ viseme: phonemeToViseme(ch, word[i + 1] ?? ''), duration });
    }
    // pausa curta entre palavras
    steps.push({ viseme: 'viseme_sil', duration: 0.03 + Math.random() * 0.04 });
  });
  return steps;
};

/* -------------------------------------------------------------------------- */
/*  Componente                                                                */
/* -------------------------------------------------------------------------- */
export const Avatar3D: React.FC<Avatar3DProps> = ({
  isSpeaking,
  isListening = false,
  speechText = '',
  emotion = 'happy',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const isListeningRef = useRef(isListening);
  const emotionRef = useRef(emotion);
  const speechTextRef = useRef(speechText);
  const startLipSyncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
    isListeningRef.current = isListening;
    emotionRef.current = emotion;
    speechTextRef.current = speechText;
    if (isSpeaking) startLipSyncRef.current?.();
  }, [isSpeaking, isListening, emotion, speechText]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;

    /* ------------------------------- CENA ---------------------------------- */
    const scene = new THREE.Scene();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);

    /* ---------------------------- ILUMINAÇÃO ------------------------------- */
    scene.add(new THREE.HemisphereLight(0xfff2e4, 0x30121f, 1.0));

    const keyLight = new THREE.DirectionalLight(0xfff4e8, 2.0);
    keyLight.position.set(1.4, 2.6, 2.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffcfa8, 0.9);
    fillLight.position.set(-2.2, 1.3, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xff7f9c, 1.9);
    rimLight.position.set(-1.3, 2.2, -2.2);
    scene.add(rimLight);

    const rimLight2 = new THREE.DirectionalLight(0xffc266, 1.1);
    rimLight2.position.set(1.8, 1.2, -2.0);
    scene.add(rimLight2);

    /* --------------------------- BOKEH DE FUNDO ------------------------------ */
    const bokehColors = [0xffb46b, 0xff8aa0, 0xffd79a, 0xff6f8a];
    const bokehGroup = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const r = 0.018 + Math.random() * 0.05;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(r, 10, 10),
        new THREE.MeshBasicMaterial({
          color: bokehColors[i % bokehColors.length],
          transparent: true,
          opacity: 0.1 + Math.random() * 0.2,
          depthWrite: false,
        })
      );
      orb.position.set((Math.random() - 0.5) * 3.2, 0.6 + Math.random() * 2.0, -1.6 - Math.random() * 1.6);
      bokehGroup.add(orb);
    }
    scene.add(bokehGroup);

    /* ------------------------- ESTADO DO LIP-SYNC ---------------------------- */
    let timeline: VisemeStep[] = [];
    let timelineIndex = 0;
    let timelineTime = 0;

    /* -------------------------- CARREGAMENTO GLB ---------------------------- */
    type MorphMap = Record<string, THREE.Mesh[]>;
    const morphMeshes: MorphMap = {};
    const bones: Record<string, THREE.Bone> = {};

    const restBones: { bone: THREE.Bone; rest: THREE.Quaternion }[] = [];
    const tmpQuat = new THREE.Quaternion();
    const axisZ = new THREE.Vector3(0, 0, 1);
    let headRest: THREE.Quaternion | null = null;
    let neckRest: THREE.Quaternion | null = null;
    let spineRest: THREE.Quaternion | null = null;
    let hipsRest: THREE.Quaternion | null = null;
    const tmpQuat2 = new THREE.Quaternion();
    const headEuler = new THREE.Euler();
    const neckEuler = new THREE.Euler();
    const spineEuler = new THREE.Euler();
    const hipsEuler = new THREE.Euler();
    let model: THREE.Group | null = null;
    let blinkAt = 1.5 + Math.random() * 2;
    let blinkPhase = -1;
    let blinkIdleAt = 2.5;
    let blinkIdlePhase = -1;

    const loader = new GLTFLoader();
    loader.load(
      '/avatars/maya.glb',
      (gltf) => {
        if (disposed) return;
        model = gltf.scene;
        scene.add(model);

        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if ((obj as THREE.Bone).isBone) {
            bones[obj.name] = obj as THREE.Bone;
          }
          if (mesh.isMesh && mesh.morphTargetDictionary) {
            const dict = mesh.morphTargetDictionary;
            if (obj.name === 'EyeLeft') { morphMeshes.eyeLeft = [mesh]; return; }
            if (obj.name === 'EyeRight') { morphMeshes.eyeRight = [mesh]; return; }
            if (obj.name === 'Wolf3D_Teeth' || dict.jawOpen !== undefined) {
              if (obj.name === 'Wolf3D_Teeth') {
                morphMeshes.teeth = [mesh];
                return;
              }
            }
            if (dict.eyeBlinkLeft !== undefined || dict.viseme_aa !== undefined) {
              morphMeshes.face = morphMeshes.face ?? [];
              morphMeshes.face.push(mesh);
            } else if (dict.eyesClosed !== undefined) {
              morphMeshes.eyes = morphMeshes.eyes ?? [];
              morphMeshes.eyes.push(mesh);
            }
            return;
          }
          if (mesh.isMesh) {
            mesh.frustumCulled = false;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;

            // Esconde óculos do avatar base
            if (obj.name.toLowerCase().includes('glasses')) obj.visible = false;

            // Veste a roupa em vinho (vestido da professora)
            if (obj.name.includes('Outfit')) {
              const mats = Array.isArray(mat) ? mat : [mat];
              mats.forEach((m) => {
                if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
                m.color.setHex(0x8c1226);
                m.roughness = 0.32;
                m.metalness = 0.22;
                m.needsUpdate = true;
              });
            }
          }
        });

        // Guarda a pose de repouso dos braços para animar sem deformar
        ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].forEach((name) => {
          const bone = bones[name];
          if (bone) restBones.push({ bone, rest: bone.quaternion.clone() });
        });

        // Rotação suave da cabeça/olhos a partir do pescoço (sem quebrar o rig)
        headRest = bones['Head']?.quaternion.clone() ?? null;
        neckRest = bones['Neck']?.quaternion.clone() ?? null;
        spineRest = bones['Spine2']?.quaternion.clone() ?? null;
        hipsRest = bones['Hips']?.quaternion.clone() ?? null;

        model.updateMatrixWorld(true);
        frameCamera();
      },
      undefined,
      (err) => {
        console.error('Falha ao carregar avatar 3D', err);
      }
    );

    /* --------------------- MORPH TARGETS (ROSTO / OLHOS) --------------------- */
    const setMorph = (meshes: THREE.Mesh[] | undefined, key: string, value: number, speed = 0.2) => {
      if (!meshes) return;
      meshes.forEach((mesh) => {
        const dict = mesh.morphTargetDictionary;
        const inf = mesh.morphTargetInfluences;
        if (!dict || !inf) return;
        const idx = dict[key];
        if (idx !== undefined) inf[idx] = lerp(inf[idx], value, speed);
      });
    };

    const applyViseme = (name: string, weight: number) => {
      VISEMES.forEach((v) => {
        setMorph(morphMeshes.face, v, v === name ? weight : 0, 0.5);
      });
      // Mandíbula acompanha a abertura da boca
      setMorph(morphMeshes.teeth, 'jawOpen', weight * 0.55, 0.5);
      setMorph(morphMeshes.face, 'jawOpen', weight * 0.45, 0.5);
    };

    const silenceAll = () => {
      VISEMES.forEach((v) => setMorph(morphMeshes.face, v, 0, 0.25));
      setMorph(morphMeshes.teeth, 'jawOpen', 0, 0.25);
      setMorph(morphMeshes.face, 'jawOpen', 0, 0.25);
    };

    startLipSyncRef.current = () => {
      timeline = buildVisemeTimeline(speechTextRef.current || 'Hello, nice to meet you!');
      timelineIndex = 0;
      timelineTime = 0;
    };

    /* -------------------------- ENQUADRAMENTO -------------------------------- */
    const frameCamera = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      renderer.setSize(w, h);

      if (!model) {
        camera.position.set(0, 1.35, 3.2);
        camera.lookAt(0, 1.35, 0);
        camera.updateProjectionMatrix();
        return;
      }

      // Enquadramento de videochamada: do topo da cabeça até a cintura,
      // calculado a partir da posição real do osso da cabeça do avatar
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const headBone = bones['Head'];
      const headY = headBone ? headBone.getWorldPosition(new THREE.Vector3()).y : box.max.y - 0.18;

      const top = Math.max(box.max.y, headY + 0.26);
      // Plano de videochamada mostrando boa parte do corpo (do topo da cabeça aos joelhos)
      const viewHeight = camera.aspect < 0.95 ? 1.55 : 1.42;
      const targetY = top - viewHeight / 2;

      const vFov = (camera.fov * Math.PI) / 180;
      const tanV = Math.tan(vFov / 2);
      const tanH = tanV * camera.aspect;

      // Distância suficiente para caber altura do enquadramento e largura dos ombros
      const distV = viewHeight / 2 / tanV;
      const distH = 0.26 / tanH;
      const dist = Math.max(distV, distH);

      camera.position.set(0, targetY + 0.01, dist);
      camera.lookAt(0, targetY + 0.01, 0);
      camBaseY = targetY + 0.01;
      camBaseDist = dist;
      camera.updateProjectionMatrix();
    };
    frameCamera();

    /* ------------------------------- ANIMAÇÃO -------------------------------- */
    const clock = new THREE.Clock();
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

    let frameId = 0;
    let camBaseY = 1.3;
    let camBaseDist = 3;
    let gazeX = 0;
    let gazeY = 0;
    let gazeTargetX = 0;
    let gazeTargetY = 0;
    let nextGaze = 1;
    let headYaw = 0;
    let headPitch = 0;
    let nodPhase = -1;
    let nextNod = 2.5;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();
      const speaking = isSpeakingRef.current;
      const listening = isListeningRef.current;
      const mood = emotionRef.current;

      if (model) {

        // Respiração + leve presença
        const breath = Math.sin(t * 1.25);
        const sway = Math.sin(t * 0.55);
        model.position.y = breath * 0.004;
        model.rotation.z = sway * 0.004;
        model.rotation.y = Math.sin(t * 0.35) * 0.02;

        const head = bones['Head'];
        const neck = bones['Neck'];
        const spine = bones['Spine2'] ?? bones['Spine1'];
        const hips = bones['Hips'];

        if (spine && spineRest) {
          spineEuler.set(0, 0, sway * 0.012);
          spine.quaternion.copy(spineRest).multiply(tmpQuat2.setFromEuler(spineEuler));
        }
        if (hips && hipsRest) {
          hipsEuler.set(0, 0, -sway * 0.01);
          hips.quaternion.copy(hipsRest).multiply(tmpQuat2.setFromEuler(hipsEuler));
        }

        // Olhar + cabeça
        if (t > nextGaze) {
          nextGaze = t + 1.1 + Math.random() * 2.2;
          const amp = speaking ? 0.5 : 1;
          gazeTargetX = (Math.random() - 0.5) * amp;
          gazeTargetY = (Math.random() - 0.5) * 0.5 * amp;
        }
        gazeX = lerp(gazeX, gazeTargetX, 0.05);
        gazeY = lerp(gazeY, gazeTargetY, 0.05);

        headYaw = lerp(
          headYaw,
          Math.sin(t * (speaking ? 0.9 : 0.35)) * 0.06 +
            (speaking ? Math.sin(t * 2.1) * 0.03 : 0) +
            (listening ? 0.05 : 0),
          0.05
        );
        headPitch = lerp(
          headPitch,
          Math.sin(t * 0.8) * 0.02 + (speaking ? Math.sin(t * 2.4) * 0.025 : 0) + (listening ? 0.02 : 0),
          0.05
        );

        if (head && headRest) {
          headEuler.set(headPitch, headYaw, Math.sin(t * 0.7) * 0.02);
          head.quaternion.copy(headRest).multiply(tmpQuat2.setFromEuler(headEuler));
        }
        if (neck && neckRest) {
          neckEuler.set(headPitch * 0.3, headYaw * 0.35, 0);
          neck.quaternion.copy(neckRest).multiply(tmpQuat2.setFromEuler(neckEuler));
        }

        // Aceno de concordância ao ouvir
        if (listening) {
          if (nodPhase < 0 && t > nextNod) nodPhase = 0;
          if (nodPhase >= 0 && head && headRest) {
            nodPhase += dt * 3.6;
            headEuler.x += Math.sin(nodPhase * 1.8) * 0.09;
            head.quaternion.copy(headRest).multiply(tmpQuat2.setFromEuler(headEuler));
            if (nodPhase > Math.PI) {
              nodPhase = -1;
              nextNod = t + 2.2 + Math.random() * 2.5;
            }
          }
        }

        // Braços: micromovimentos sutis a partir da pose de repouso do avatar
        const gest = speaking ? 1 : 0.35;
        restBones.forEach(({ bone, rest }) => {
          const amp = 0.02 + 0.05 * gest;
          const phase = bone.name.includes('Left') ? 0 : 1.6;
          const wobble = Math.sin(t * 1.35 + phase) * amp;
          tmpQuat.setFromAxisAngle(axisZ, wobble);
          bone.quaternion.copy(rest).multiply(tmpQuat);
        });

        /* --------------------------- PISCAR / OLHAR -------------------------- */
        if (blinkPhase < 0 && t > blinkAt) blinkPhase = 0;
        let blinkVal = 0;
        if (blinkPhase >= 0) {
          blinkPhase += dt * 12;
          blinkVal = Math.sin(Math.min(Math.PI, blinkPhase));
          if (blinkPhase >= Math.PI) {
            blinkPhase = -1;
            blinkAt = t + 1.8 + Math.random() * 3.2;
            blinkVal = 0;
          }
        }
        setMorph(morphMeshes.face, 'eyeBlinkLeft', blinkVal, 0.55);
        setMorph(morphMeshes.face, 'eyeBlinkRight', blinkVal, 0.55);
        setMorph(morphMeshes.eyes, 'eyesClosed', blinkVal, 0.55);

        // Globo ocular segue a direção do olhar
        setMorph(morphMeshes.eyeLeft, 'eyeLookOutLeft', Math.max(0, gazeX) * 0.6, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookInLeft', Math.max(0, -gazeX) * 0.6, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookInRight', Math.max(0, gazeX) * 0.6, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookOutRight', Math.max(0, -gazeX) * 0.6, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookUpLeft', Math.max(0, -gazeY) * 0.45, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookUpRight', Math.max(0, -gazeY) * 0.45, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookDownLeft', Math.max(0, gazeY) * 0.45, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookDownRight', Math.max(0, gazeY) * 0.45, 0.12);

        /* --------------------------- EXPRESSÕES ------------------------------- */
        const browUp = speaking ? 0.16 : mood === 'curious' ? 0.4 : listening ? 0.14 : 0.06;
        const browWobble = Math.sin(t * 0.9) * 0.05;
        setMorph(morphMeshes.face, 'browInnerUp', browUp + browWobble, 0.05);
        setMorph(morphMeshes.face, 'browOuterUpLeft', browUp * 0.8, 0.05);
        setMorph(morphMeshes.face, 'browOuterUpRight', browUp * 0.8, 0.05);

        const smile = speaking ? 0.16 : 0.32 + Math.sin(t * 0.6) * 0.05;
        setMorph(morphMeshes.face, 'mouthSmileLeft', smile, 0.06);
        setMorph(morphMeshes.face, 'mouthSmileRight', smile, 0.06);

        // Piscadinha / aperto de olhos ocasional quando está ouvindo
        if (!speaking && blinkIdlePhase < 0 && t > blinkIdleAt) blinkIdlePhase = 0;
        if (blinkIdlePhase >= 0) {
          blinkIdlePhase += dt * 2.4;
          const squint = Math.max(0, Math.sin(blinkIdlePhase)) * 0.3;
          setMorph(morphMeshes.face, 'eyeSquintLeft', squint, 0.2);
          setMorph(morphMeshes.face, 'eyeSquintRight', squint, 0.2);
          if (blinkIdlePhase > Math.PI) {
            blinkIdlePhase = -1;
            blinkIdleAt = t + 3 + Math.random() * 4;
          }
        }

        /* ------------------------------ LIP-SYNC ------------------------------ */
        if (speaking) {
          if (timeline.length === 0) startLipSyncRef.current?.();
          if (timeline.length > 0) {
            timelineTime += dt;
            let step = timeline[timelineIndex];
            while (step && timelineTime > step.duration) {
              timelineTime -= step.duration;
              timelineIndex = (timelineIndex + 1) % timeline.length;
              step = timeline[timelineIndex];
            }
            if (step) {
              const energy = 0.6 + 0.4 * Math.abs(Math.sin(t * 3.4));
              applyViseme(step.viseme, step.viseme === 'viseme_sil' ? 0 : 0.8 * energy + 0.2);
            }
          }
        } else {
          silenceAll();
          timeline = [];
          timelineIndex = 0;
          timelineTime = 0;
        }
      }

      // Câmera levemente "viva" (como uma webcam de verdade)
      camera.position.x = Math.sin(t * 0.23) * 0.006;
      camera.position.y = camBaseY + Math.sin(t * 0.31) * 0.004;
      camera.position.z = camBaseDist + Math.sin(t * 0.19) * 0.012;
      camera.lookAt(camera.position.x * 0.5, camBaseY, 0);

      bokehGroup.rotation.y = Math.sin(t * 0.12) * 0.05;
      renderer.render(scene, camera);
    };

    animate();

    const resizeObserver = new ResizeObserver(() => frameCamera());
    resizeObserver.observe(container);
    window.addEventListener('resize', frameCamera);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', frameCamera);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            Object.values(m).forEach((v) => {
              if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
            });
            m.dispose();
          });
        } else if (mat) {
          Object.values(mat).forEach((v) => {
            if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
          });
          mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_28%,#5a1a2c_0%,#2b1020_42%,#0a0710_100%)]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Vinheta de webcam */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,transparent_38%,rgba(3,7,18,0.78)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
    </div>
  );
};
