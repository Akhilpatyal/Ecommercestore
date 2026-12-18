"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { pouch } from "./Pouch";

function dispose(object) {
  const resources = new Set();
  object.traverse((mesh) => {
    if (mesh.geometry) resources.add(mesh.geometry);
    for (const mat of [mesh.material].flat().filter(Boolean)) {
      resources.add(mat);
      for (const field of Object.values(mat))
        if (field?.isTexture) resources.add(field);
    }
  });
  resources.forEach((item) => item.dispose());
}
export default function ModelView({ product, palette, onPhoto }) {
  const host = useRef(null),
    actions = useRef(null);
  const [spinning, setSpinning] = useState(false),
    [expanded, setExpanded] = useState(false);
  const rotating = useRef(false);
  useEffect(() => {
    rotating.current = spinning;
    actions.current?.("play");
  }, [spinning]);
  useEffect(() => {
    if (!expanded) return;
    const last = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (e) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = last;
    };
  }, [expanded]);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    const container = host.current;
    let renderer,
      controls,
      observer,
      stopped = false;
    let frame;
    const scene = new THREE.Scene();
    function unavailable() {
      if (!stopped) setStatus("error");
    }
    async function setup() {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
      });
      if (!context) throw Error("WebGL unavailable");
      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        antialias: true,
        alpha: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      canvas.addEventListener("webglcontextlost", unavailable);
      container.appendChild(canvas);
      const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
      controls = new OrbitControls(camera, canvas);
      controls.enablePan = false;
      controls.rotateSpeed = 0.76;
      controls.zoomSpeed = 0.85;
      scene.add(new THREE.HemisphereLight(0xfffaf3, 0xffebd8, 1.55));
      for (const [x, y, z, power] of [
        [-4, 5, 5, 2.05],
        [5, 1, -4, 2.1],
        [1, 2, 5, 0.55],
      ]) {
        const lamp = new THREE.DirectionalLight(0xffffff, power);
        lamp.position.set(x, y, z);
        scene.add(lamp);
      }
      let model;
      if (product.modelUrl) {
        const { GLTFLoader } =
          await import("three/addons/loaders/GLTFLoader.js");
        if (stopped) return;
        const gltf = await new GLTFLoader().loadAsync(product.modelUrl);
        model = gltf.scene;
        if (stopped) {
          dispose(model);
          return;
        }
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const scale = 2.8 / Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(scale)) {
          dispose(model);
          throw Error("Empty model");
        }
        const wrapper = new THREE.Group();
        model.position.sub(box.getCenter(new THREE.Vector3()));
        wrapper.add(model);
        wrapper.scale.setScalar(scale);
        model = wrapper;
      } else model = pouch(product, palette);
      scene.add(model);
      const render = () => {
        if (!stopped) renderer.render(scene, camera);
      };
      let distance = 6.1;
      function reset() {
        camera.position.setFromSphericalCoords(distance, 1.445, 0.43);
        controls.target.set(0, 0, 0);
        controls.update();
        render();
      }
      function tick() {
        if (stopped || !rotating.current) return;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.1;
        controls.update();
        controls.autoRotate = false;
        frame = requestAnimationFrame(tick);
      }
      function move(key) {
        if (key === "play") {
          cancelAnimationFrame(frame);
          tick();
          return;
        }
        setSpinning(false);
        if (key === "Home") {
          reset();
          return;
        }
        const sphere = new THREE.Spherical().setFromVector3(camera.position);
        if (key === "ArrowRight") sphere.theta -= 0.25;
        if (key === "ArrowLeft") sphere.theta += 0.25;
        if (key === "ArrowUp") sphere.phi -= 0.19;
        if (key === "ArrowDown") sphere.phi += 0.19;
        if (key === "+") sphere.radius *= 0.8;
        if (key === "-") sphere.radius *= 1.25;
        camera.position.setFromSpherical(sphere.makeSafe());
        controls.update();
        render();
      }
      function resize() {
        const w = container.clientWidth,
          h = container.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const prior = distance;
        distance = 6.1 * Math.max(1, 1 / camera.aspect);
        controls.minDistance = distance * 0.35;
        controls.maxDistance = distance * 1.65;
        camera.position.multiplyScalar(distance / prior);
        controls.update();
        render();
      }
      actions.current = move;
      controls.addEventListener("change", render);
      reset();
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(container);
      setStatus("ready");
    }
    setup().catch(unavailable);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      actions.current = null;
      observer?.disconnect();
      controls?.dispose();
      dispose(scene);
      if (renderer) {
        renderer.domElement.removeEventListener(
          "webglcontextlost",
          unavailable,
        );
        renderer.domElement.remove();
        renderer.dispose();
        renderer.forceContextLoss();
      }
    };
  }, [product, palette]);
  return (
    <div className={expanded ? "viewer expanded" : "viewer"}>
      <div className="modelStage" onPointerDown={() => setSpinning(false)}>
        <div
          ref={host}
          className="modelCanvas"
          tabIndex={0}
          role="group"
          aria-label={
            product.name +
            " 3D preview. Arrow keys rotate, plus and minus zoom, Home resets."
          }
          onKeyDown={(event) => {
            if (
              [
                "ArrowUp",
                "ArrowDown",
                "ArrowLeft",
                "ArrowRight",
                "+",
                "-",
                "Home",
                "=",
              ].includes(event.key)
            ) {
              event.preventDefault();
              actions.current?.(event.key === "=" ? "+" : event.key);
            }
          }}
        />
        {status === "loading" && <span role="status">Loading 3D view…</span>}
        {status === "error" && (
          <div className="modelError" role="alert">
            3D preview unavailable.
            <button onClick={onPhoto}>Show photos</button>
          </div>
        )}
      </div>
      {status === "ready" && (
        <div className="modelControls">
          <button
            aria-pressed={spinning}
            onClick={() => setSpinning(!spinning)}
          >
            {spinning ? "Pause" : "Spin"}
          </button>
          <button onClick={() => setExpanded(!expanded)}>
            {expanded ? "Exit" : "Full screen"}
          </button>
          <button aria-label="Zoom out" onClick={() => actions.current?.("-")}>
            −
          </button>
          <button aria-label="Zoom in" onClick={() => actions.current?.("+")}>
            +
          </button>
          <button
            aria-label="Reset view"
            onClick={() => actions.current?.("Home")}
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );
}
