"use client";

import React, { useEffect, useRef } from "react";

/**
 * Interactive WebGL 3D perspective grid & obsidian nebula backdrop
 * derived from the Stitch Nexus-3D Spatial Design System.
 */
export function SpatialBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext("webgl") ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return;

    let rafId = 0;
    let disposed = false;

    const syncSize = () => {
      if (!canvas) return;
      const w = canvas.clientWidth || window.innerWidth || 1280;
      const h = canvas.clientHeight || window.innerHeight || 720;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(syncSize)
        : null;
    ro?.observe(canvas);
    syncSize();

    const vs = `
      attribute vec2 a_position;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    const fs = `
      precision highp float;
      uniform float u_time;
      uniform vec2 u_resolution;
      uniform vec2 u_mouse;

      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.y, u_resolution.x);
        vec3 color = vec3(0.027, 0.031, 0.051);

        float horizon = -0.18;
        float depth = 1.0 / (abs(uv.y - horizon) + 0.09);
        vec2 gridUV = vec2(uv.x * depth * 0.72, depth * 0.42 + u_time * 0.14);
        vec2 grid = abs(fract(gridUV - 0.5) - 0.5);
        float line = min(grid.x, grid.y);
        float gridMask = 1.0 - smoothstep(0.0, 0.045, line);

        vec2 mOffset = (u_mouse / max(u_resolution, vec2(1.0)) - 0.5) * 0.15;
        vec2 centerGlow = uv - vec2(0.18 * sin(u_time * 0.28), 0.1 * cos(u_time * 0.2)) - mOffset;
        float dist = length(centerGlow);
        vec3 nebula1 = vec3(0.03, 0.22, 0.24) * exp(-dist * 2.2);
        vec3 nebula2 = vec3(0.36, 0.19, 0.04) * exp(-length(uv + vec2(0.32, 0.22)) * 2.8);

        float gridFade = smoothstep(5.5, 0.0, depth) * smoothstep(0.0, 0.85, abs(uv.y - horizon));
        color += (nebula1 + nebula2) * 0.85;
        color += vec3(0.10, 0.56, 0.52) * gridMask * gridFade * 0.16;
        color += vec3(0.76, 0.48, 0.14) * gridMask * gridFade * 0.09;

        float vig = 1.0 - length(uv * 0.68);
        color *= clamp(vig, 0.42, 1.0);

        gl_FragColor = vec4(color, 1.0);
      }
    `;

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };

    const vert = compile(gl.VERTEX_SHADER, vs);
    const frag = compile(gl.FRAGMENT_SHADER, fs);
    if (!vert || !frag) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vert);
    gl.attachShader(prog, frag);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const pos = gl.getAttribLocation(prog, "a_position");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, "u_time");
    const uRes = gl.getUniformLocation(prog, "u_resolution");
    const uMouse = gl.getUniformLocation(prog, "u_mouse");

    const mouse = { x: canvas.width / 2, y: canvas.height / 2 };
    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width && rect.height) {
        mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
        mouse.y = (1 - (e.clientY - rect.top) / rect.height) * canvas.height;
      }
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    const render = (t: number) => {
      if (disposed) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (uTime) gl.uniform1f(uTime, t * 0.001);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uMouse) gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 opacity-50">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="absolute -top-24 left-1/4 h-96 w-96 rounded-full bg-teal-500/8 blur-[130px]" />
      <div className="absolute right-10 top-64 h-[28rem] w-[28rem] rounded-full bg-amber-500/10 blur-[140px]" />
    </div>
  );
}
