/* ==========================================================================
   Точка Сияния — 3D-сцена: кристально-прозрачное розовое стекло (Optical Glass)
   Двухпроходный шейдер BackSide + FrontSide:
   • истинная прозрачность в центре (видно фон сквозь стекло)
   • поглощение Бера–Ламберта и глубокий розовый Френель на гранях (не сливается с фоном)
   • внутренний каустический блик и тёмная рефракционная кайма, как у настоящего стекла
   • острые студийные блики и тонкая призматическая дисперсия
   ========================================================================== */

(function () {
  "use strict";

  function makeTeardropGeometry(radialSegments) {
    const pts = [];
    const N = 112;
    for (let i = N; i >= 0; i--) {
      const t = (i / N) * Math.PI;
      const y = Math.cos(t) * 1.28;
      const sinHalf = Math.sin(t * 0.5);
      // Скульптурная, упругая форма капли с чётким силуэтом
      const r = Math.sin(t) * Math.pow(sinHalf, 1.3) * 1.14;
      pts.push(new window.THREE.Vector2(Math.max(r, 0.0004), y));
    }
    const geo = new window.THREE.LatheGeometry(pts, radialSegments);
    geo.computeVertexNormals();
    return geo;
  }

  function createCausticTexture(THREE) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    // Тень + яркий розовый каустический фокус от преломления света сквозь стекло
    const outer = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    outer.addColorStop(0.0, "rgba(235, 110, 152, 0.38)");
    outer.addColorStop(0.28, "rgba(210, 92, 134, 0.22)");
    outer.addColorStop(0.55, "rgba(112, 68, 82, 0.14)");
    outer.addColorStop(1.0, "rgba(112, 68, 82, 0)");
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, size, size);

    const focus = ctx.createRadialGradient(120, 120, 0, 128, 128, 44);
    focus.addColorStop(0.0, "rgba(255, 225, 236, 0.72)");
    focus.addColorStop(0.5, "rgba(244, 132, 168, 0.28)");
    focus.addColorStop(1.0, "rgba(244, 132, 168, 0)");
    ctx.fillStyle = focus;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createGlassMaterial(THREE, options) {
    const isBack = Boolean(options.isBack);
    const uniforms = {
      uTime: { value: 0 },
      uLight1: { value: new THREE.Vector3(0.55, 0.85, 0.75).normalize() },
      uLight2: { value: new THREE.Vector3(-0.85, 0.25, 0.55).normalize() },
      uRimLight: { value: new THREE.Vector3(0.15, -0.75, -0.65).normalize() },
      uTintCore: { value: new THREE.Color(options.tintCore || "#ff9ec0") },
      uTintEdge: { value: new THREE.Color(options.tintEdge || "#c93f6e") },
      uTintDeep: { value: new THREE.Color(options.tintDeep || "#7a1d41") },
      uCausticColor: { value: new THREE.Color(options.causticColor || "#ffe0ec") },
      uOpacityScale: { value: options.opacityScale ?? 1.0 },
      uIsBack: { value: isBack ? 1.0 : 0.0 },
    };

    const vertexShader = /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vViewNormal;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `;

    const fragmentShader = /* glsl */ `
      uniform float uTime;
      uniform vec3 uLight1;
      uniform vec3 uLight2;
      uniform vec3 uRimLight;
      uniform vec3 uTintCore;
      uniform vec3 uTintEdge;
      uniform vec3 uTintDeep;
      uniform vec3 uCausticColor;
      uniform float uOpacityScale;
      uniform float uIsBack;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vViewNormal;

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);
        if (uIsBack > 0.5) N = -N;

        float NdotV = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - NdotV, 2.35);
        float rimSharp = pow(1.0 - NdotV, 4.2);

        // Отражение и преломление
        vec3 R = reflect(-V, N);
        vec3 H1 = normalize(uLight1 + V);
        vec3 H2 = normalize(uLight2 + V);

        if (uIsBack > 0.5) {
          // Внутренняя задняя стенка стекла: мягкое розовое преломление + внутренняя каустика снизу
          float innerCaustic = pow(clamp(dot(N, normalize(vec3(0.2, -0.85, 0.5))), 0.0, 1.0), 3.0);
          float innerGlow = smoothstep(-1.1, 0.25, -vLocalPos.y) * innerCaustic;
          float backSpec = pow(max(dot(N, H2), 0.0), 32.0) * 0.45;

          vec3 col = mix(uTintCore, uTintEdge, fresnel * 0.85);
          col += uCausticColor * innerGlow * 0.95;
          col += vec3(1.0, 0.94, 0.96) * backSpec;

          float alpha = (0.06 + fresnel * 0.34 + innerGlow * 0.24 + backSpec * 0.35) * uOpacityScale;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
          return;
        }

        // --- Передняя поверхность кристального розового стекла ---

        // 1. Поглощение Бера-Ламберта: кристально-прозрачно в центре, насыщенный розовый хрусталь по краям
        vec3 glassColor = mix(uTintCore, uTintEdge, smoothstep(0.08, 0.78, fresnel));

        // 2. Тёмная рефракционная кайма (контрастный обод настоящего толстого стекла, чтобы НЕ сливаться со светлым фоном)
        float darkBand = smoothstep(0.42, 0.74, 1.0 - NdotV) * (1.0 - smoothstep(0.84, 0.98, 1.0 - NdotV));
        glassColor = mix(glassColor, uTintDeep, darkBand * 0.58);

        // 3. Нижний внутренний каустический полумесяц (свет проходит через каплю и собирается в нижней дуге)
        float lowerArc = 1.0 - smoothstep(-0.95, 0.35, vLocalPos.y);
        float causticMask = lowerArc * pow(1.0 - NdotV, 1.2) * (1.0 - smoothstep(0.3, 0.95, 1.0 - NdotV));
        glassColor = mix(glassColor, uCausticColor, causticMask * 0.72);

        // 4. Лёгкая призматическая дисперсия по самому краю стекла
        vec3 prism = vec3(
          smoothstep(0.1, 0.9, vViewNormal.x * 0.5 + 0.5),
          0.35,
          smoothstep(0.1, 0.9, -vViewNormal.x * 0.5 + 0.5)
        );
        glassColor += (prism - 0.35) * rimSharp * 0.28;

        // 5. Студийные блики (острый главный софтбокс + вытянутая лента-отражение + боковой блик)
        float specSharp = pow(max(dot(N, H1), 0.0), 190.0);
        float specSoft = pow(max(dot(N, H1), 0.0), 28.0) * 0.28;

        // Вертикальный студийный софтбокс-блик вдоль изгиба стекла
        float strip = smoothstep(0.82, 0.97, dot(normalize(vec3(R.x * 1.4, R.y * 0.35, R.z)), normalize(vec3(0.45, 0.2, 0.85))));
        float specSide = pow(max(dot(N, H2), 0.0), 90.0) * 0.65;
        float rimGlow = pow(max(dot(N, uRimLight), 0.0), 2.5) * fresnel;

        vec3 highlights = vec3(1.0) * (specSharp * 1.45 + strip * 0.72)
                        + vec3(1.0, 0.92, 0.96) * (specSoft + specSide)
                        + uCausticColor * rimGlow * 0.55;

        vec3 finalColor = glassColor + highlights;

        // 6. Истинная прозрачность: центр почти насквозь прозрачный (~0.10), грани чёткие и насыщенные (~0.88), блики яркие
        float baseAlpha = 0.09 + fresnel * 0.74 + darkBand * 0.28 + causticMask * 0.22;
        float specAlpha = clamp(specSharp * 0.96 + strip * 0.72 + specSide * 0.55 + specSoft * 0.32, 0.0, 0.96);
        float finalAlpha = clamp(max(baseAlpha, specAlpha) * uOpacityScale, 0.0, 0.96);

        gl_FragColor = vec4(finalColor, finalAlpha);
      }
    `;

    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: isBack ? THREE.BackSide : THREE.FrontSide,
    });
  }

  function createBubbleMaterial(THREE) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uLight: { value: new THREE.Vector3(0.5, 0.85, 0.75).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPosW = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vec3 V = normalize(cameraPosition - vPosW);
          vec3 N = normalize(vNormalW);
          float f = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
          vec3 H = normalize(uLight + V);
          float spec = pow(max(dot(N, H), 0.0), 64.0);
          vec3 col = mix(vec3(1.0, 0.85, 0.91), vec3(1.0), clamp(f + spec, 0.0, 1.0));
          float alpha = clamp(f * 0.65 + spec * 0.95 + 0.05, 0.0, 0.95);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
  }

  function buildGlassDrop(THREE, geo, backMat, frontMat) {
    const holder = new THREE.Group();

    const backMesh = new THREE.Mesh(geo, backMat);
    backMesh.renderOrder = 1;
    holder.add(backMesh);

    const frontMesh = new THREE.Mesh(geo, frontMat);
    frontMesh.renderOrder = 3;
    holder.add(frontMesh);

    return holder;
  }

  function initDropScene(container) {
    const THREE = window.THREE;
    if (!THREE || !container) return null;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = window.innerWidth < 768;
    const lite = isMobile && (navigator.hardwareConcurrency || 4) <= 4;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      container.classList.add("webgl-fallback");
      return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ("outputEncoding" in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      32,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 0.35, 7.6);

    const group = new THREE.Group();
    scene.add(group);

    const dropGeo = makeTeardropGeometry(lite ? 64 : 128);

    // Материалы кристально-прозрачного розового стекла
    const mainBackMat = createGlassMaterial(THREE, {
      isBack: true,
      tintCore: "#ff9fc2",
      tintEdge: "#d44b79",
      causticColor: "#ffe8f0",
      opacityScale: 0.95,
    });

    const mainFrontMat = createGlassMaterial(THREE, {
      isBack: false,
      tintCore: "#ff9bc0",
      tintEdge: "#cf3f70",
      tintDeep: "#7a1d41",
      causticColor: "#ffeaf1",
      opacityScale: 1.0,
    });

    // Главная стеклянная капля
    const mainDrop = buildGlassDrop(THREE, dropGeo, mainBackMat, mainFrontMat);
    group.add(mainDrop);

    // Внутренние хрустальные микропузырьки, парящие внутри прозрачной капли
    const bubbleMat = createBubbleMaterial(THREE);
    const bubbleGeo = new THREE.SphereGeometry(1, 16, 16);
    const bubbles = [];
    const bubbleCount = lite ? 12 : 24;
    for (let i = 0; i < bubbleCount; i++) {
      const r = 0.02 + Math.random() * 0.055;
      const b = new THREE.Mesh(bubbleGeo, bubbleMat);
      b.scale.setScalar(r);
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.08 + Math.random() * 0.52;
      const baseY = -0.82 + Math.random() * 1.15;
      b.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist);
      b.renderOrder = 2;
      group.add(b);
      bubbles.push({
        mesh: b,
        baseX: b.position.x,
        baseY,
        speed: 0.45 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        amp: 0.035 + Math.random() * 0.055,
      });
    }

    // Сателлитные мини-капли из того же прозрачного розового стекла
    const sat1 = buildGlassDrop(THREE, dropGeo, mainBackMat, mainFrontMat);
    sat1.scale.setScalar(0.25);
    sat1.position.set(-1.42, -0.78, 0.55);
    sat1.rotation.set(0.08, 0, 0.34);
    group.add(sat1);

    const sat2 = buildGlassDrop(THREE, dropGeo, mainBackMat, mainFrontMat);
    sat2.scale.setScalar(0.16);
    sat2.position.set(1.45, 1.06, -0.32);
    sat2.rotation.set(-0.06, 0, -0.3);
    group.add(sat2);

    const sat3 = buildGlassDrop(THREE, dropGeo, mainBackMat, mainFrontMat);
    sat3.scale.setScalar(0.11);
    sat3.position.set(1.06, -1.04, 0.82);
    sat3.rotation.set(0.12, 0, -0.2);
    group.add(sat3);

    // Розовый каустический блик-тень под каплей
    const causticMat = new THREE.MeshBasicMaterial({
      map: createCausticTexture(THREE),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const caustic = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), causticMat);
    caustic.rotation.x = -Math.PI / 2;
    caustic.position.set(0, -1.82, 0);
    caustic.renderOrder = 0;
    group.add(caustic);

    // Интерактивное состояние
    let scrollProgress = 0;
    let smoothProgress = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let isVisible = true;
    let rafId = 0;

    const onPointerMove = (e) => {
      if (reduced) return;
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const heroSection = document.getElementById("top");
    const updateScrollProgress = () => {
      if (!heroSection) return;
      const rect = heroSection.getBoundingClientRect();
      const maxScroll = Math.max(1, heroSection.offsetHeight - window.innerHeight);
      scrollProgress = Math.min(1, Math.max(0, -rect.top / maxScroll));
    };
    window.addEventListener("scroll", updateScrollProgress, { passive: true });
    updateScrollProgress();

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", resize, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: "120px" }
    );
    io.observe(container);

    const clock = new THREE.Clock();
    const targetPos = new THREE.Vector3();
    let firstFrame = true;

    function getViewportAtZ0() {
      const dist = camera.position.length();
      const vFov = (camera.fov * Math.PI) / 180;
      const height = 2 * Math.tan(vFov / 2) * dist;
      const width = height * camera.aspect;
      return { width, height, aspect: camera.aspect };
    }

    function animate() {
      rafId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const delta = Math.min(0.05, clock.getDelta());
      const t = reduced ? 0 : clock.elapsedTime;

      smoothProgress += (scrollProgress - smoothProgress) * Math.min(1, delta * 5.2);
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, delta * 4.5);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, delta * 4.5);

      const p = smoothProgress;
      const e = p * p * (3 - 2 * p);

      // Орбитальный облёт камеры + живой отклик на курсор
      const theta = -0.22 + e * 2.05 + pointer.x * 0.24;
      const radius = 7.4 - e * 0.65;
      const camY = 0.35 + e * 0.85 + pointer.y * 0.3;
      camera.position.set(Math.sin(theta) * radius, camY, Math.cos(theta) * radius);
      camera.lookAt(0, 0, 0);

      // Блик софтбокса плавно скользит по стеклу за курсором
      mainFrontMat.uniforms.uTime.value = t;
      mainBackMat.uniforms.uTime.value = t;
      mainFrontMat.uniforms.uLight1.value.set(0.55 + pointer.x * 0.45, 0.85 + pointer.y * 0.35, 0.75).normalize();
      mainBackMat.uniforms.uLight1.value.copy(mainFrontMat.uniforms.uLight1.value);
      bubbleMat.uniforms.uLight.value.copy(mainFrontMat.uniforms.uLight1.value);

      const vp = getViewportAtZ0();
      const wide = vp.aspect > 1.15;

      const baseX = wide ? vp.width * 0.2 : 0;
      const baseY = wide ? 0.04 : vp.height * 0.19;
      const endX = wide ? vp.width * 0.3 : 0;
      const endY = wide ? -vp.height * 0.08 : vp.height * 0.3;

      targetPos.set(baseX + (endX - baseX) * e, baseY + (endY - baseY) * e, 0);
      if (firstFrame) {
        group.position.copy(targetPos);
        firstFrame = false;
      } else {
        group.position.lerp(targetPos, reduced ? 1 : 0.18);
      }
      group.position.y += Math.sin(t * 0.85) * 0.028;

      group.rotation.z = -pointer.x * 0.1 + Math.sin(t * 0.5) * 0.025;
      group.rotation.x = pointer.y * 0.08;

      const s0 = wide ? 1.06 : 0.84;
      const sc = s0 * (1 - e * 0.34) * (1 + Math.sin(t * 0.95) * 0.015);
      group.scale.set(sc, sc * (1 - e * 0.05), sc);

      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.mesh.position.y = b.baseY + Math.sin(t * b.speed + b.phase) * b.amp;
        b.mesh.position.x = b.baseX + Math.cos(t * b.speed * 0.7 + b.phase) * (b.amp * 0.45);
      }

      sat1.position.y = -0.78 + Math.sin(t * 0.9 + 1.0) * 0.065;
      sat2.position.y = 1.06 + Math.sin(t * 0.7 + 2.4) * 0.06;
      sat3.position.y = -1.04 + Math.cos(t * 1.05 + 0.6) * 0.055;

      caustic.scale.setScalar(1 + Math.sin(t * 0.85) * 0.05);
      causticMat.opacity = 0.9 * (1 - e * 0.55);

      renderer.render(scene, camera);
    }

    animate();

    return {
      destroy() {
        cancelAnimationFrame(rafId);
        io.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("scroll", updateScrollProgress);
        window.removeEventListener("resize", resize);
        renderer.dispose();
      },
    };
  }

  window.initDropScene = initDropScene;
})();
