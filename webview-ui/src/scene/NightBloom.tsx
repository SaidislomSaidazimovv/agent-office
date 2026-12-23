import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// ── Tungi porlash (S9-3) ─────────────────────────────────────
// Kechasi neon, lampalar va monitorlar atrofida yumshoq nur. Faqat "High"
// sifatda va lampalar yonganda yoqiladi (App.tsx).
//
// Sahna ODATDAGIDEK ekranga chiziladi (ACES + sRGB, shaffof shift / yorug'lik
// dog'lari / shisha displey fazosida aralashadi), keyin tayyor kadrdan nusxa
// olinadi va porlash ustiga QO'SHILADI. EffectComposer (sahna chiziqli HDR
// buferda) bu yarim shaffof qatlamlarni boshqacha aralashtirib, butun tungi
// ofisni xira qilib qo'yardi — shu bois u ishlatilmaydi.
//
// O'tishlar: kadr nusxasi (blit, draw call emas) → yorug' joylar chorak
// o'lchamda → gorizontal + vertikal xiralash → ekranga qo'shish: 4 ta to'liq
// ekran chizish. Faqat JS shader'lar — webview CSP'ga mos.

/** Displey fazosidagi (0..1) shu yorqinlikdan yuqorisi porlaydi — deyarli
 *  to'yingan nur manbalari (neon, lampa diski, ekran). Poldagi yorug'lik
 *  dog'lari (~0.94) porlamaydi — aks holda oq dog' bo'lib kuyib ketardi. */
const THRESHOLD = 0.96;
const KNEE = 0.03;
const STRENGTH = 0.8;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function shader(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) {
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
}

/** Canvas ichida turadi; mavjud bo'lganda kadrni o'zi chizadi (useFrame 1). */
export default function NightBloom() {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const res = useMemo(() => {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    const a = new THREE.WebGLRenderTarget(1, 1, opt);
    const b = new THREE.WebGLRenderTarget(1, 1, opt);
    const frame = new THREE.FramebufferTexture(1, 1);
    const bright = shader(
      /* glsl */ `uniform sampler2D tDiffuse; uniform float threshold; uniform float knee; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = max(c.r, max(c.g, c.b));
        float w = smoothstep(threshold - knee, threshold + knee, l);
        gl_FragColor = vec4(c * w, 1.0);
      }`,
      { tDiffuse: { value: frame }, threshold: { value: THRESHOLD }, knee: { value: KNEE } },
    );
    const blur = shader(
      /* glsl */ `uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
      void main() {
        // 9 nuqtali gauss (chiziqli tanlash bilan 5 ta o'qish)
        vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
        c += texture2D(tDiffuse, vUv + dir * 1.3846153846).rgb * 0.3162162162;
        c += texture2D(tDiffuse, vUv - dir * 1.3846153846).rgb * 0.3162162162;
        c += texture2D(tDiffuse, vUv + dir * 3.2307692308).rgb * 0.0702702703;
        c += texture2D(tDiffuse, vUv - dir * 3.2307692308).rgb * 0.0702702703;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
    );
    const add = shader(
      /* glsl */ `uniform sampler2D tBloom; uniform float strength; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tBloom, vUv).rgb * strength, 1.0); }`,
      { tBloom: { value: a.texture }, strength: { value: STRENGTH } },
      // Faqat rang qo'shiladi; alfa tegilmaydi — aks holda bino tashqarisidagi
      // shaffof fon (sahifa rangi) qora bo'lib qolardi.
      {
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        transparent: true,
      },
    );
    return { a, b, frame, bright, blur, add, quad: new FullScreenQuad() };
  }, []);

  const buf = useMemo(() => new THREE.Vector2(), []);
  useEffect(() => {
    gl.getDrawingBufferSize(buf);
    const w = Math.max(1, Math.floor(buf.x)), h = Math.max(1, Math.floor(buf.y));
    // FramebufferTexture o'lchami chizish buferi bilan bir xil bo'lishi shart
    res.frame.dispose();
    res.frame = new THREE.FramebufferTexture(w, h);
    // chorak o'lchamga tushirishda chiziqli filtr (standart — eng yaqin nuqta)
    res.frame.minFilter = res.frame.magFilter = THREE.LinearFilter;
    res.bright.uniforms.tDiffuse.value = res.frame;
    res.a.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    res.b.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
  }, [gl, res, buf, size.width, size.height, dpr]);

  useEffect(() => {
    // Kadrga bir necha render bo'ladi; gl.info har render'da nollansa perf
    // o'lchovi (PerfHud) faqat oxirgi o'tishni ko'rardi. Kadr boshida o'zimiz
    // nollaymiz — sahna + soya + porlash o'tishlari birga sanaladi.
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
      res.a.dispose();
      res.b.dispose();
      res.frame.dispose();
      res.bright.dispose();
      res.blur.dispose();
      res.add.dispose();
      res.quad.dispose();
    };
  }, [gl, res]);

  useFrame(() => {
    gl.info.reset();
    gl.setRenderTarget(null);
    gl.render(scene, camera);
    gl.copyFramebufferToTexture(res.frame);

    const q = res.quad;
    q.material = res.bright;
    gl.setRenderTarget(res.a);
    q.render(gl);

    res.blur.uniforms.tDiffuse.value = res.a.texture;
    (res.blur.uniforms.dir.value as THREE.Vector2).set(1 / res.a.width, 0);
    q.material = res.blur;
    gl.setRenderTarget(res.b);
    q.render(gl);

    res.blur.uniforms.tDiffuse.value = res.b.texture;
    (res.blur.uniforms.dir.value as THREE.Vector2).set(0, 1 / res.a.height);
    gl.setRenderTarget(res.a);
    q.render(gl);

    const auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(null);
    q.material = res.add;
    q.render(gl);
    gl.autoClear = auto;
  }, 1);

  return null;
}
