"use client";

/**
 * Monsoon rain: streaks that fall around the camera, all moved on the graphics card (no
 * per-frame work on the CPU), fading in and out with the rain switch.
 */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { getUi } from "./state";
import { seeded } from "./textures";

const SPAN = new THREE.Vector3(60, 26, 60);

export default function Rain({ drops }: { drops: number }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const offset = new Float32Array(drops * 2 * 3);
    const end = new Float32Array(drops * 2);
    const rand = seeded(17);
    for (let i = 0; i < drops; i++) {
      const x = rand();
      const y = rand();
      const z = rand();
      offset.set([x, y, z, x, y, z], i * 6);
      end[i * 2] = 0;
      end[i * 2 + 1] = 1;
    }
    // The real positions are worked out in the shader; this attribute only sets the count.
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(drops * 2 * 3), 3));
    g.setAttribute("aOffset", new THREE.BufferAttribute(offset, 3));
    g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }, [drops]);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uSpan: { value: SPAN }, uAmount: { value: 0 } }),
    [],
  );
  const amount = useRef(0);

  useFrame(({ camera, clock }, dt) => {
    const m = material.current;
    if (!m) return;
    amount.current += ((getUi().rain ? 1 : 0) - amount.current) * Math.min(1, dt * 0.8);
    m.uniforms.uAmount.value = amount.current;
    m.uniforms.uTime.value = clock.elapsedTime;
    m.uniforms.uCenter.value.copy(camera.position);
    m.visible = amount.current > 0.01;
  });

  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          attribute vec3 aOffset;
          attribute float aEnd;
          uniform float uTime;
          uniform vec3 uCenter;
          uniform vec3 uSpan;
          varying float vFade;
          void main() {
            // Fixed to the world in x and z (so the rain does not slide with the camera), falling in y.
            vec3 p;
            p.x = mod(aOffset.x * uSpan.x - uCenter.x + uSpan.x * 0.5, uSpan.x) - uSpan.x * 0.5 + uCenter.x;
            p.z = mod(aOffset.z * uSpan.z - uCenter.z + uSpan.z * 0.5, uSpan.z) - uSpan.z * 0.5 + uCenter.z;
            p.y = mod(aOffset.y * uSpan.y - uTime * 19.0, uSpan.y);
            // Each drop is a short streak, slanted a little by the wind.
            p.y += aEnd * 0.7;
            p.x += aEnd * 0.12;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vFade = clamp(1.0 - (-mv.z) / 45.0, 0.0, 1.0);
            gl_Position = projectionMatrix * mv;
          }
        `}
        fragmentShader={`
          uniform float uAmount;
          varying float vFade;
          void main() {
            gl_FragColor = vec4(0.70, 0.78, 0.92, 0.38 * vFade * uAmount);
          }
        `}
      />
    </lineSegments>
  );
}
