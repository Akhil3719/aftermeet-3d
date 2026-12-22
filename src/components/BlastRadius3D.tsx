"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Eye, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { computeGraphLayout } from "@/lib/orchestrator";
import type { CriticalPathImpact, Task } from "@/types/vachan";

interface BlastRadius3DProps {
  tasks: Task[];
  criticalPathImpact: CriticalPathImpact;
  simulatedNowIso: string;
  onInspectWhy: (task: Task) => void;
}

interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  scale: number;
}

const STATE_HEX: Record<string, number> = {
  Confirmed: 0x10b981,
  DeclaredDone: 0xf59e0b,
  Blocked: 0xef4444,
  Overdue: 0xf43f5e,
  Countered: 0xf97316,
  Promised: 0x38bdf8,
  PendingAccept: 0x71717a,
};

export function BlastRadius3D({
  tasks,
  criticalPathImpact,
  simulatedNowIso,
  onInspectWhy,
}: BlastRadius3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, ProjectedLabel>>({});

  const cameraCtrlRef = useRef<{
    theta: number;
    phi: number;
    radius: number;
    reset: () => void;
    zoomBy: (delta: number) => void;
  }>({
    theta: 0.45,
    phi: 0.95,
    radius: 15,
    reset: () => {},
    zoomBy: () => {},
  });

  const impactedSet = useMemo(
    () => new Set(criticalPathImpact.impactedTaskIds),
    [criticalPathImpact.impactedTaskIds]
  );
  const criticalSet = useMemo(
    () => new Set(criticalPathImpact.criticalPathIds),
    [criticalPathImpact.criticalPathIds]
  );

  const nowMs = Date.parse(simulatedNowIso);

  const taskStatusInfo = useMemo(() => {
    const map = new Map<
      string,
      { isOverdue: boolean; isImpacted: boolean; isCritical: boolean; colorHex: number }
    >();
    for (const task of tasks) {
      const deadlineMs = task.deadline_ist
        ? Date.parse(`${task.deadline_ist}T18:00:00+05:30`)
        : NaN;
      const isOverdue =
        task.state !== "Confirmed" &&
        !Number.isNaN(deadlineMs) &&
        !Number.isNaN(nowMs) &&
        deadlineMs < nowMs;
      const isImpacted = impactedSet.has(task.id);
      const isCritical = criticalSet.has(task.id);

      let colorHex = STATE_HEX[task.state] ?? 0x38bdf8;
      if (task.state !== "Confirmed" && (task.state === "Blocked" || isOverdue)) {
        colorHex = STATE_HEX.Overdue;
      } else if (isImpacted && task.state !== "Confirmed") {
        colorHex = 0xf43f5e;
      }

      map.set(task.id, { isOverdue, isImpacted, isCritical, colorHex });
    }
    return map;
  }, [tasks, nowMs, impactedSet, criticalSet]);

  const tasksRef = useRef(tasks);
  const onInspectWhyRef = useRef(onInspectWhy);

  useEffect(() => {
    tasksRef.current = tasks;
    onInspectWhyRef.current = onInspectWhy;
  }, [tasks, onInspectWhy]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07080d, 0.028);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x07080d, 0.9);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xbbe6ff, 0.75));
    const keyLight = new THREE.PointLight(0x38bdf8, 2.6, 50);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xf59e0b, 1.8, 50);
    rimLight.position.set(-8, 6, -6);
    scene.add(rimLight);

    // 3D Floor Grid
    const grid = new THREE.GridHelper(30, 24, 0x1e3a5f, 0x111827);
    grid.position.y = -3.2;
    scene.add(grid);

    // Ambient floating star particles
    const starCount = 160;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 32;
      starPositions[i * 3 + 1] = (Math.random() - 0.3) * 18;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.08,
      transparent: true,
      opacity: 0.45,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Compute 3D node positions from DAG layout
    const layout2d = computeGraphLayout(tasks);
    const xs = Object.values(layout2d).map((p) => p.x);
    const ys = Object.values(layout2d).map((p) => p.y);
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 0;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxY = ys.length ? Math.max(...ys) : 0;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const nodePositions = new Map<string, THREE.Vector3>();
    const nodeMeshes: THREE.Mesh[] = [];
    const ringMeshes: { mesh: THREE.Mesh; speed: number }[] = [];

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const p2 = layout2d[task.id] ?? { x: 0, y: 0 };
      const info = taskStatusInfo.get(task.id);
      const colorHex = info?.colorHex ?? 0x38bdf8;
      const isHot = Boolean(info?.isImpacted || info?.isOverdue || task.state === "Blocked");

      const x3 = (p2.x - midX) / 70;
      const y3 = -(p2.y - midY) / 75 + (isHot ? 0.55 : 0);
      const z3 = info?.isCritical ? 1.4 : ((i % 2 === 0 ? -1 : 1) * 0.9);
      const pos = new THREE.Vector3(x3, y3, z3);
      nodePositions.set(task.id, pos);

      const coreGeo = isHot
        ? new THREE.OctahedronGeometry(0.66, 0)
        : new THREE.IcosahedronGeometry(0.58, 1);
      const coreMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: isHot ? 0.65 : 0.32,
        roughness: 0.25,
        metalness: 0.6,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.copy(pos);
      core.userData = { taskId: task.id };
      scene.add(core);
      nodeMeshes.push(core);

      // Orbital ring around node
      const ringGeo = new THREE.TorusGeometry(0.88, 0.032, 12, 48);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isHot ? 0.85 : 0.45,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(pos);
      ring.rotation.x = Math.PI / 2.4;
      scene.add(ring);
      ringMeshes.push({ mesh: ring, speed: isHot ? 1.8 : 0.7 });
    }

    // Glowing 3D dependency curves + animated traveling pulses
    const pulses: {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      offset: number;
      speed: number;
    }[] = [];

    for (const task of tasks) {
      const childPos = nodePositions.get(task.id);
      if (!childPos) continue;

      for (const edge of task.dependency_edges) {
        const parentPos = nodePositions.get(edge.parent_id);
        if (!parentPos) continue;

        const parentInfo = taskStatusInfo.get(edge.parent_id);
        const childInfo = taskStatusInfo.get(task.id);
        const hotEdge = Boolean(
          parentInfo?.isOverdue ||
            parentInfo?.isImpacted ||
            childInfo?.isImpacted ||
            !edge.confirmed
        );

        const mid = parentPos
          .clone()
          .add(childPos)
          .multiplyScalar(0.5)
          .add(new THREE.Vector3(0, 0.65, 0.45));
        const curve = new THREE.QuadraticBezierCurve3(parentPos, mid, childPos);
        const tubeGeo = new THREE.TubeGeometry(
          curve,
          24,
          hotEdge ? 0.042 : 0.025,
          8,
          false
        );
        const edgeColor = !edge.confirmed
          ? 0xf59e0b
          : hotEdge
            ? 0xf43f5e
            : 0x38bdf8;
        const tubeMat = new THREE.MeshBasicMaterial({
          color: edgeColor,
          transparent: true,
          opacity: hotEdge ? 0.85 : 0.55,
        });
        scene.add(new THREE.Mesh(tubeGeo, tubeMat));

        const pulseGeo = new THREE.SphereGeometry(hotEdge ? 0.11 : 0.075, 10, 10);
        const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
        scene.add(pulseMesh);
        pulses.push({
          mesh: pulseMesh,
          curve,
          offset: Math.random(),
          speed: hotEdge ? 0.55 : 0.3,
        });
      }
    }

    // Orbit & pointer interaction
    const ctrl = cameraCtrlRef.current;
    ctrl.theta = 0.25;
    ctrl.phi = 1.22;
    ctrl.radius = Math.max(10.5, Math.min(18, tasks.length * 1.9 + 7));

    const updateCamera = () => {
      camera.position.x =
        ctrl.radius * Math.sin(ctrl.phi) * Math.sin(ctrl.theta);
      camera.position.y = ctrl.radius * Math.cos(ctrl.phi);
      camera.position.z =
        ctrl.radius * Math.sin(ctrl.phi) * Math.cos(ctrl.theta);
      camera.lookAt(0, 0, 0);
    };

    ctrl.reset = () => {
      ctrl.theta = 0.25;
      ctrl.phi = 1.22;
      ctrl.radius = Math.max(10.5, Math.min(18, tasks.length * 1.9 + 7));
      updateCamera();
    };
    ctrl.zoomBy = (delta: number) => {
      ctrl.radius = Math.max(6, Math.min(26, ctrl.radius + delta));
      updateCamera();
    };

    updateCamera();

    let dragging = false;
    let moved = false;
    let prevX = 0;
    let prevY = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (dragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        ctrl.theta -= dx * 0.008;
        ctrl.phi = Math.max(0.35, Math.min(Math.PI - 0.35, ctrl.phi - dy * 0.008));
        prevX = e.clientX;
        prevY = e.clientY;
        updateCamera();
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) {
        const tid = hits[0].object.userData.taskId as string | undefined;
        setHoveredId(tid ?? null);
        dom.style.cursor = "pointer";
      } else {
        setHoveredId(null);
        dom.style.cursor = "grab";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging && !moved) {
        const rect = dom.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(nodeMeshes, false);
        if (hits.length > 0) {
          const tid = hits[0].object.userData.taskId as string | undefined;
          const found = tasksRef.current.find((t) => t.id === tid);
          if (found) onInspectWhyRef.current(found);
        }
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      ctrl.zoomBy(e.deltaY * 0.01);
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const animate = () => {
      const elapsed = clock.getElapsedTime();

      stars.rotation.y = elapsed * 0.025;
      for (const m of nodeMeshes) {
        m.rotation.y = elapsed * 0.45;
        m.rotation.x = Math.sin(elapsed * 0.6) * 0.15;
      }
      for (const r of ringMeshes) {
        r.mesh.rotation.z = elapsed * r.speed;
      }
      for (const p of pulses) {
        const t = (elapsed * p.speed + p.offset) % 1;
        p.curve.getPoint(t, p.mesh.position);
      }

      renderer.render(scene, camera);

      // Project 3D positions to 2D overlay labels
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 540;
      const nextLabels: Record<string, ProjectedLabel> = {};
      for (const [id, pos] of nodePositions.entries()) {
        projVec.copy(pos).add(new THREE.Vector3(0, -0.92, 0)).project(camera);
        const visible = projVec.z < 1 && projVec.z > -1;
        nextLabels[id] = {
          id,
          x: (projVec.x * 0.5 + 0.5) * w,
          y: (-projVec.y * 0.5 + 0.5) * h,
          visible,
          scale: Math.max(0.75, Math.min(1.08, 1.3 - projVec.z * 0.4)),
        };
      }
      setLabels(nextLabels);

      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      renderer.dispose();
    };
  }, [tasks, taskStatusInfo]);

  const blastScore = useMemo(() => {
    if (tasks.length === 0) return 0;
    const atRiskCount = Array.from(taskStatusInfo.values()).filter(
      (i) => i.isOverdue || i.isImpacted
    ).length;
    const blockedCount = tasks.filter((t) => t.state === "Blocked").length;
    return Math.min(
      100,
      Math.round(((atRiskCount + blockedCount * 1.4) / tasks.length) * 100)
    );
  }, [tasks, taskStatusInfo]);

  return (
    <div className="relative h-[580px] w-full overflow-hidden rounded-2xl border border-sky-500/20 bg-[#07080D] shadow-2xl">
      {/* WebGL Three.js Canvas Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* 3D Projected Interactive Node Badges */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {tasks.map((task) => {
          const p = labels[task.id];
          if (!p || !p.visible) return null;
          const info = taskStatusInfo.get(task.id);
          const isHovered = hoveredId === task.id;
          const borderCls = info?.isOverdue || task.state === "Blocked"
            ? "border-rose-500/60 bg-rose-950/80 text-rose-100"
            : info?.isImpacted
              ? "border-amber-500/60 bg-amber-950/80 text-amber-100"
              : task.state === "Confirmed"
                ? "border-emerald-500/50 bg-emerald-950/75 text-emerald-100"
                : "border-sky-500/40 bg-[#0B0F1A]/85 text-zinc-100";

          return (
            <div
              key={task.id}
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                transform: `translate(-50%, 0) scale(${isHovered ? 1.06 : p.scale})`,
              }}
              className={`pointer-events-auto absolute z-10 max-w-[190px] rounded-lg border px-2.5 py-1.5 backdrop-blur-md transition-shadow ${borderCls} ${
                isHovered ? "ring-2 ring-sky-400/60 shadow-lg shadow-sky-500/25" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="font-bold">
                  {task.id} · {task.owner ?? "TBD"}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectWhy(task);
                  }}
                  className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300 hover:bg-sky-500/30"
                >
                  <Eye className="h-2.5 w-2.5" />
                  Why →
                </button>
              </div>
              <div className="mt-0.5 truncate text-[11px] font-medium">
                {task.text}
              </div>
              <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] opacity-80">
                <span>{info?.isOverdue ? "Overdue" : task.state}</span>
                <span>{task.deadline_ist ?? "TBD"}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Left Controls */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="rounded-xl border border-white/10 bg-[#0B0D14]/85 px-3 py-1.5 backdrop-blur-md">
          <div className="font-mono text-[10px] uppercase tracking-wider text-sky-300">
            3D WebGL Spatial Orbit
          </div>
          <div className="text-[10px] text-zinc-400">
            Drag to orbit · Scroll to zoom · Click node or Why →
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0B0D14]/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => cameraCtrlRef.current.zoomBy(-2)}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => cameraCtrlRef.current.zoomBy(2)}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => cameraCtrlRef.current.reset()}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="Reset 3D camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Top Right Blast-Radius Gauge */}
      <div className="absolute right-3 top-3 z-20 rounded-xl border border-white/10 bg-[#0B0D14]/85 px-3 py-2 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 font-mono text-[10px]">
          <span className="uppercase tracking-wider text-zinc-400">
            Blast Risk
          </span>
          <span
            className={`font-bold ${
              blastScore >= 50
                ? "text-rose-400"
                : blastScore >= 20
                  ? "text-amber-300"
                  : "text-emerald-400"
            }`}
          >
            {blastScore}%
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full transition-all duration-300 ${
              blastScore >= 50
                ? "bg-gradient-to-r from-amber-400 to-rose-500"
                : "bg-gradient-to-r from-emerald-400 to-sky-400"
            }`}
            style={{ width: `${blastScore}%` }}
          />
        </div>
      </div>

      {/* Bottom Legend (Includes Overdue) */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-[#0B0D14]/85 px-3 py-1.5 font-mono text-[10px] text-zinc-300 backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-400" />
          Promised
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-orange-400" />
          Countered
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          Blocked
        </span>
        <span className="flex items-center gap-1.5 text-rose-300">
          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          Overdue
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Declared done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Confirmed
        </span>
        <span className="flex items-center gap-1.5 text-amber-200">
          <span className="h-2 w-2 rounded-full border border-amber-300 bg-amber-500/40" />
          Impacted
        </span>
      </div>
    </div>
  );
}
