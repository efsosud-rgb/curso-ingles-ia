import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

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

    // Ambiente de estúdio (IBL) para reflexos realistas de CGI
    /* ----------------- AMBIENTE (IBL) DE ESTÚDIO PROCEDURAL --------------- */
    // Gera reflexos e luz de ambiente realistas sem depender de arquivos HDR
    const buildStudioEnvironment = () => {
      const envScene = new THREE.Scene();
      const roomGeo = new THREE.SphereGeometry(12, 32, 16);
      const roomMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vec3 d = normalize(vPos);
            float up = smoothstep(-0.6, 1.0, d.y);
            vec3 floorCol = vec3(0.16, 0.05, 0.08);
            vec3 ceilCol = vec3(0.95, 0.88, 0.82);
            vec3 color = mix(floorCol, ceilCol, up);
            // softbox grande à direita
            float box1 = smoothstep(0.55, 0.95, dot(d, normalize(vec3(0.9, 0.35, 0.4))));
            // softbox de recorte à esquerda atrás
            float box2 = smoothstep(0.6, 0.98, dot(d, normalize(vec3(-0.8, 0.3, -0.6))));
            color += vec3(1.0, 0.92, 0.85) * box1 * 6.0;
            color += vec3(1.0, 0.5, 0.6) * box2 * 3.0;
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(roomGeo, roomMat));
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromScene(envScene, 0.02);
      pmrem.dispose();
      roomGeo.dispose();
      roomMat.dispose();
      return rt;
    };
    const envRT = buildStudioEnvironment();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.3;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);

    /* --------------------- PÓS-PROCESSAMENTO CINEMATOGRÁFICO ----------------- */
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.6, 0.92);
    composer.addPass(bloom);

    // Vinheta, grão de filme, aberração cromática e leve realce de cor
    const cinematicShader = {
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform vec2 uResolution;
        varying vec2 vUv;

        float rand(vec2 co) {
          return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec2 uv = vUv;
          vec2 centered = uv - 0.5;
          float dist = length(centered);

          // Aberração cromática sutil nas bordas (lente cinematográfica)
          float ca = dist * dist * 0.0022;
          vec3 color;
          color.r = texture2D(tDiffuse, uv + centered * ca).r;
          color.g = texture2D(tDiffuse, uv).g;
          color.b = texture2D(tDiffuse, uv - centered * ca).b;

          // Vinheta
          float vignette = smoothstep(0.92, 0.28, dist);
          color *= mix(0.58, 1.0, vignette);

          // Contraste e saturação cinematográficos (perfil teal/âmbar suave)
          color = (color - 0.5) * 1.12 + 0.5;
          float luma = dot(color, vec3(0.299, 0.587, 0.114));
          color = mix(vec3(luma), color, 1.14);
          color.rgb += vec3(0.012, 0.002, -0.008);

          // Grão de filme
          float grain = rand(uv * uResolution + uTime * 60.0) - 0.5;
          color += grain * 0.035;

          // Leve fade nos pretos (look de cinema)
          color = color * 0.985 + 0.008;

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    };
    const cinematicPass = new ShaderPass(cinematicShader);
    composer.addPass(cinematicPass);
    composer.addPass(new OutputPass());

    /* ---------------------------- ILUMINAÇÃO ------------------------------- */
    scene.add(new THREE.HemisphereLight(0xfff2e4, 0x2a0e1a, 0.85));

    // Key light (softbox principal, quente)
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.4);
    keyLight.position.set(1.6, 2.5, 2.6);
    scene.add(keyLight);

    // Fill light (luz de preenchimento suave, fria)
    const fillLight = new THREE.DirectionalLight(0xdfe9ff, 0.85);
    fillLight.position.set(-2.4, 1.4, 1.9);
    scene.add(fillLight);

    // Rim lights (contorno cinematográfico)
    const rimLight = new THREE.DirectionalLight(0xff7091, 2.6);
    rimLight.position.set(-1.5, 2.3, -2.2);
    scene.add(rimLight);

    const rimLight2 = new THREE.DirectionalLight(0xffc266, 1.7);
    rimLight2.position.set(1.9, 1.3, -2.0);
    scene.add(rimLight2);

    // Hair light (destaque no cabelo)
    const hairLight = new THREE.SpotLight(0xffd9a8, 14, 6, Math.PI * 0.22, 0.55, 1.6);
    hairLight.position.set(0.3, 2.5, -1.2);
    hairLight.target.position.set(0, 1.6, 0);
    scene.add(hairLight);
    scene.add(hairLight.target);

    /* --------------------------- FUNDO CINEMATOGRÁFICO ----------------------- */
    // Painel de fundo com gradiente quente + desfoque (profundidade de campo)
    const backdropGeo = new THREE.PlaneGeometry(9, 5.2);
    const backdropMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        void main() {
          vec2 uv = vUv;

          // Gradiente base (sala com luz âmbar e sombras vinho)
          vec3 top = vec3(0.11, 0.03, 0.06);
          vec3 mid = vec3(0.26, 0.08, 0.11);
          vec3 bottom = vec3(0.05, 0.02, 0.04);
          vec3 color = mix(bottom, mid, smoothstep(0.0, 0.55, uv.y));
          color = mix(color, top, smoothstep(0.5, 1.0, uv.y) * 0.85);

          // Bolhas de luz desfocadas (bokeh) atrás da personagem
          for (int i = 0; i < 12; i++) {
            float fi = float(i);
            vec2 pos = vec2(hash(vec2(fi, 1.0)), 0.15 + hash(vec2(fi, 7.0)) * 0.75);
            float radius = 0.05 + hash(vec2(fi, 3.0)) * 0.09;
            float d = length((uv - pos) * vec2(1.4, 1.0));
            float glow = smoothstep(radius, 0.0, d);
            vec3 tint = mix(vec3(1.0, 0.55, 0.25), vec3(1.0, 0.35, 0.45), hash(vec2(fi, 5.0)));
            color += tint * glow * 0.16;
          }

          // Luz suave vinda da esquerda (softbox fora de foco)
          float soft = smoothstep(0.75, 0.0, length((uv - vec2(0.12, 0.72)) * vec2(0.9, 1.3)));
          color += vec3(1.0, 0.72, 0.45) * soft * 0.13;

          // Leve respiração da luz
          color *= 1.0 + 0.015 * sin(uTime * 0.7);

          gl_FragColor = vec4(color, 1.0);
        }
      `,
      depthWrite: false,
    });
    const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
    backdrop.position.set(0, 1.4, -2.6);
    scene.add(backdrop);

    /* ------------------------- ESTADO DO LIP-SYNC ---------------------------- */
    let timeline: VisemeStep[] = [];
    let timelineIndex = 0;
    let timelineTime = 0;

    /* -------------------------- CARREGAMENTO GLB ---------------------------- */
    type MorphMap = Record<string, THREE.Mesh[]>;
    const morphMeshes: MorphMap = {};
    const bones: Record<string, THREE.Bone> = {};

    const armRestBones: { bone: THREE.Bone; rest: THREE.Quaternion }[] = [];
    /* poseRest declarado no escopo do efeito para uso no carregamento */
    const armAxis = new THREE.Vector3(0, 0, 1);

    /**
     * Abaixa os braços da T-pose para uma postura natural.
     * amount: 0 = T-pose, 1 = braços totalmente ao lado do corpo.
     */
    const applyArmPose = (amount: number, t: number) => {
      const left = bones['LeftArm'];
      const right = bones['RightArm'];
      if (left && poseRest['LeftArm']) {
        const q = new THREE.Quaternion().setFromAxisAngle(armAxis, -0.92 * amount);
        left.quaternion.copy(poseRest['LeftArm']).multiply(q);
      }
      if (right && poseRest['RightArm']) {
        const q = new THREE.Quaternion().setFromAxisAngle(armAxis, 0.92 * amount);
        right.quaternion.copy(poseRest['RightArm']).multiply(q);
      }
      // Cotovelos levemente dobrados, mãos à frente do corpo
      const foreL = bones['LeftForeArm'];
      const foreR = bones['RightForeArm'];
      if (foreL && poseRest['LeftForeArm']) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.25, 0.1));
        foreL.quaternion.copy(poseRest['LeftForeArm']).multiply(q);
      }
      if (foreR && poseRest['RightForeArm']) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, -0.25, -0.1));
        foreR.quaternion.copy(poseRest['RightForeArm']).multiply(q);
      }
    };
    const tmpQuat = new THREE.Quaternion();
    const axisZ = new THREE.Vector3(0, 0, 1);
    const poseRest: Record<string, THREE.Quaternion> = {};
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

    const textureCache: THREE.Texture[] = [];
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
            // Globo ocular (movimentos de olhar) e pálpebras
            if (obj.name === 'Eye_Mesh') {
              // O globo ocular é único (olho esquerdo + direito no mesmo mesh)
              morphMeshes.eyeLeft = [mesh];
              morphMeshes.eyeRight = [mesh];
              morphMeshes.eyes = morphMeshes.eyes ?? [];
              morphMeshes.eyes.push(mesh);
            }
            if (obj.name === 'EyeAO_Mesh' || obj.name === 'Eyelash_Mesh') {
              morphMeshes.face = morphMeshes.face ?? [];
              if (!morphMeshes.face.includes(mesh)) morphMeshes.face.push(mesh);
            }
            if (obj.name === 'Head_Mesh') {
              morphMeshes.face = morphMeshes.face ?? [];
              morphMeshes.face.push(mesh);
            }
            if (obj.name === 'Teeth_Mesh' || obj.name === 'Tongue_Mesh') {
              morphMeshes.teeth = morphMeshes.teeth ?? [];
              morphMeshes.teeth.push(mesh);
            }
          }

          if (mesh.isMesh) {
            mesh.frustumCulled = false;
            const maxAniso = renderer.capabilities.getMaxAnisotropy();
            const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[];

            mats.forEach((m) => {
              if (!m) return;
              ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((key) => {
                const tex = (m as unknown as Record<string, THREE.Texture | null>)[key];
                if (tex && tex.isTexture) {
                  if (key === 'map' || key === 'emissiveMap') tex.colorSpace = THREE.SRGBColorSpace;
                  tex.anisotropy = maxAniso;
                  tex.generateMipmaps = true;
                  tex.minFilter = THREE.LinearMipmapLinearFilter;
                  tex.magFilter = THREE.LinearFilter;
                  tex.needsUpdate = true;
                  if (!textureCache.includes(tex)) textureCache.push(tex);
                }
              });

              const n = obj.name;

              // Pele realista: brilho difuso, sem aparência de plástico
              if (n === 'Head_Mesh' || n === 'Body_Mesh') {
                m.roughness = 0.62;
                m.metalness = 0.0;
                m.envMapIntensity = 0.45;
                m.normalScale?.set(1.1, 1.1);
                m.color.setHex(0xffffff);
              }

              // Olhos úmidos
              if (n === 'Eye_Mesh') {
                m.roughness = 0.06;
                m.metalness = 0.0;
                m.envMapIntensity = 1.8;
              }

              // Cílios e sombra dos olhos (alpha)
              if (n === 'Eyelash_Mesh' || n === 'EyeAO_Mesh') {
                m.transparent = true;
                m.depthWrite = false;
                m.alphaTest = 0.05;
                m.roughness = 0.5;
              }

              // Dentes e língua
              if (n === 'Teeth_Mesh' || n === 'Tongue_Mesh') {
                m.roughness = n === 'Teeth_Mesh' ? 0.2 : 0.5;
                m.envMapIntensity = 1.0;
              }

              m.needsUpdate = true;
            });
          }
        });

        // Pose de descanso: braços caem naturalmente junto ao corpo (sem "T-pose")
        /* poseRest declarado no escopo do efeito para uso no carregamento */
        ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].forEach((name) => {
          const bone = bones[name];
          if (bone) poseRest[name] = bone.quaternion.clone();
        });
        applyArmPose(0.55, 0);

        ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].forEach((name) => {
          const bone = bones[name];
          if (bone) armRestBones.push({ bone, rest: bone.quaternion.clone() });
        });

        // Rotação suave da cabeça/olhos a partir do pescoço (sem quebrar o rig)
        /* --------------- FIGURINO: vestido vinho + cabelo castanho -------------- */
        // Aplicado como tint multiplicativo para preservar as texturas originais
        // (shapes, recortes e transparências do cabelo e da roupa).
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[];
          mats.forEach((m) => {
            if (!m) return;
            if (obj.name === 'avaturn_hair_0' || obj.name === 'avaturn_hair_1') {
              m.color.setHex(0x6b4632);   // castanho escuro
              m.roughness = 0.34;
              m.metalness = 0.04;
              m.transparent = false;
              m.needsUpdate = true;
            }
            if (obj.name === 'avaturn_look_0') {
              m.color.setHex(0x8f1526);   // vinho
              m.roughness = 0.66;
              m.metalness = 0.02;
              m.envMapIntensity = 0.5;
              m.needsUpdate = true;
            }
            if (obj.name === 'avaturn_shoes_0') {
              m.color.setHex(0x201014);
              m.roughness = 0.5;
              m.needsUpdate = true;
            }
          });
        });

        ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].forEach((name) => {
          const bone = bones[name];
          if (bone) poseRest[name] = bone.quaternion.clone();
        });
        applyArmPose(0.55, 0);

        ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].forEach((name) => {
          const bone = bones[name];
          if (bone) armRestBones.push({ bone, rest: bone.quaternion.clone() });
        });

        // Rotação suave da cabeça/olhos a partir do pescoço (sem quebrar o rig)
        /* --------------- FIGURINO: vestido vinho + cabelo castanho -------------- */
        const outfitLook = new THREE.MeshStandardMaterial({
          color: 0x6b0d1c,          // vinho
          roughness: 0.62,          // cetim suave (não parece látex)
          metalness: 0.04,
          envMapIntensity: 0.55,
          side: THREE.DoubleSide,
        });
        const outfitTrim = new THREE.MeshStandardMaterial({
          color: 0x4a0812,
          roughness: 0.7,
          metalness: 0.02,
          side: THREE.DoubleSide,
        });
        const hairBrown = new THREE.MeshStandardMaterial({
          color: 0x3a2118,          // castanho escuro
          roughness: 0.36,
          metalness: 0.05,
          envMapIntensity: 0.8,
          side: THREE.DoubleSide,
        });

        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const n = obj.name;

          // Roupas: substitui o look de academia pelo vestido vinho
          if (n === 'avaturn_look_0') { mesh.material = outfitLook; mesh.visible = true; }
          if (n === 'avaturn_shoes_0') { mesh.material = outfitTrim; mesh.visible = true; }

          // Cabelo: castanho escuro em vez do louro
          if (n === 'avaturn_hair_0' || n === 'avaturn_hair_1') { mesh.material = hairBrown; }
        });

        headRest = bones['Head']?.quaternion.clone() ?? null;
        neckRest = bones['Neck']?.quaternion.clone() ?? null;
        spineRest = bones['Spine2']?.quaternion.clone() ?? null;
        hipsRest = bones['Hips']?.quaternion.clone() ?? null;

        // Calibra a textura da pele para um tom mais quente e realista
        textureCache.forEach((tex) => {
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        });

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
      composer.setSize(w, h);
      bloom.resolution.set(w, h);
      (cinematicPass.uniforms.uResolution.value as THREE.Vector2).set(w, h);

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

      const top = Math.max(box.max.y, headY + 0.3);
      // close-up cinematográfico: busto e rosto em destaque (como uma webcam próxima)
      const viewHeight = camera.aspect < 0.95 ? 0.66 : 0.6;
      const targetY = top - viewHeight / 2;

      const vFov = (camera.fov * Math.PI) / 180;
      const tanV = Math.tan(vFov / 2);
      const tanH = tanV * camera.aspect;

      // Distância suficiente para caber altura do enquadramento e largura dos ombros
      const distV = viewHeight / 2 / tanV;
      const distH = 0.3 / tanH;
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
        armRestBones.forEach(({ bone, rest }) => {
          const amp = 0.012 + 0.045 * gest;
          const phase = bone.name.includes('Left') ? 0 : 1.6;
          const wobble = Math.sin(t * 1.25 + phase) * amp;
          tmpQuat.setFromAxisAngle(axisZ, wobble);
          const swing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(t * 0.9 + phase) * amp * 1.2);
          bone.quaternion.copy(rest).multiply(tmpQuat).multiply(swing);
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
        // Direção do olhar (mesmo mesh contém os dois globos oculares)
        const eyeAmt = Math.min(0.7, Math.abs(gazeX)) * 0.75;
        setMorph(morphMeshes.eyeLeft, 'eyeLookOutLeft', gazeX > 0 ? eyeAmt : 0, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookInLeft', gazeX < 0 ? eyeAmt : 0, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookOutRight', gazeX > 0 ? eyeAmt : 0, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookInRight', gazeX < 0 ? eyeAmt : 0, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookUpLeft', Math.max(0, -gazeY) * 0.35, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookUpRight', Math.max(0, -gazeY) * 0.35, 0.12);
        setMorph(morphMeshes.eyeLeft, 'eyeLookDownLeft', Math.max(0, gazeY) * 0.35, 0.12);
        setMorph(morphMeshes.eyeRight, 'eyeLookDownRight', Math.max(0, gazeY) * 0.35, 0.12);

        /* --------------------------- EXPRESSÕES ------------------------------- */
        const browUp = speaking ? 0.22 : mood === 'curious' ? 0.5 : listening ? 0.2 : 0.08;
        const browWobble = Math.sin(t * 0.8) * 0.06;
        setMorph(morphMeshes.face, 'browInnerUp', browUp + browWobble, 0.05);
        setMorph(morphMeshes.face, 'browOuterUpLeft', browUp * 0.85, 0.05);
        setMorph(morphMeshes.face, 'browOuterUpRight', browUp * 0.85, 0.05);

        const smile = speaking ? 0.3 : 0.55 + Math.sin(t * 0.6) * 0.08;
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

        // Olhos mais abertos em momentos de escuta/curiosidade (quebra o olhar "robótico")
        const wide = listening ? 0.14 + Math.sin(t * 0.7) * 0.06 : 0;
        setMorph(morphMeshes.face, 'eyeWideLeft', wide, 0.05);
        setMorph(morphMeshes.face, 'eyeWideRight', wide, 0.05);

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

      // Câmera com respiração sutil, como uma webcam real
      camera.position.x = Math.sin(t * 0.23) * 0.006;
      camera.position.y = camBaseY + Math.sin(t * 0.31) * 0.004;
      camera.position.z = camBaseDist + Math.sin(t * 0.19) * 0.012;
      camera.lookAt(camera.position.x * 0.5, camBaseY, 0);

      backdropMat.uniforms.uTime.value = t;
      cinematicPass.uniforms.uTime.value = t;
      composer.render();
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
      composer.dispose();
      envRT.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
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
