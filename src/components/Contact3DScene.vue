<script setup lang="ts">
import { ref } from 'vue'

const tiltX = ref(0)
const tiltY = ref(0)

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2
  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2
  tiltY.value = Number((nx * 7).toFixed(2))
  tiltX.value = Number((-ny * 5).toFixed(2))
}

function resetTilt() {
  tiltX.value = 0
  tiltY.value = 0
}
</script>

<template>
  <div
    class="contact-3d-stage"
    aria-hidden="true"
    @pointermove="onPointerMove"
    @pointerleave="resetTilt"
  >
    <div
      class="scene-3d-rig"
      :style="{
        transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
      }"
    >
      <!-- Ambient ground shadow -->
      <div class="scene-ground-shadow"></div>

      <!-- 3D Orbital Rings -->
      <div class="orbit-ring orbit-ring-outer">
        <span class="orbit-pulse-dot"></span>
      </div>
      <div class="orbit-ring orbit-ring-inner"></div>

      <!-- Center 3D Glassmorphic Laptop -->
      <div class="laptop-3d-assembly">
        <!-- Laptop Screen Lid -->
        <div class="laptop-lid">
          <div class="laptop-camera-dot"></div>
          <div class="laptop-screen">
            <div class="laptop-screen-glow"></div>
            <svg class="laptop-brand-chevron" width="44" height="44" viewBox="0 0 44 44" fill="none">
              <path
                d="M15 10L29 22L15 34"
                stroke="#0062FF"
                stroke-width="6.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </div>

        <!-- Laptop Keyboard Base -->
        <div class="laptop-base">
          <div class="laptop-keyboard-grid">
            <span v-for="k in 24" :key="k" class="laptop-key"></span>
          </div>
          <div class="laptop-trackpad"></div>
        </div>
      </div>

      <!-- Floating 3D Node 1: Frosted Glass Mail Card (Lower Left) -->
      <div class="float-3d-node node-mail">
        <div class="node-glass-card">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <rect x="2" y="4" width="20" height="16" rx="3.5" fill="#DBEAFE" stroke="#2563EB" stroke-width="1.6" />
            <path d="M3 6.5L12 13L21 6.5" stroke="#0062FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
      </div>

      <!-- Floating 3D Node 2: Blue Chat Bubble (Upper Right) -->
      <div class="float-3d-node node-chat">
        <div class="node-chat-bubble">
          <span class="chat-dot d1"></span>
          <span class="chat-dot d2"></span>
          <span class="chat-dot d3"></span>
        </div>
      </div>

      <!-- Floating 3D Node 3: Cyan-Blue Phone Disc (Right Foreground) -->
      <div class="float-3d-node node-phone">
        <div class="node-phone-disc">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.contact-3d-stage {
  position: relative;
  width: 100%;
  height: 290px;
  display: grid;
  place-items: center;
  perspective: 1100px;
  user-select: none;
  overflow: visible;
}

.scene-3d-rig {
  position: relative;
  width: 320px;
  height: 250px;
  transform-style: preserve-3d;
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  display: grid;
  place-items: center;
}

.scene-ground-shadow {
  position: absolute;
  bottom: 18px;
  width: 210px;
  height: 36px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(0, 98, 255, 0.2) 0%, rgba(7, 14, 36, 0.06) 55%, transparent 78%);
  filter: blur(8px);
  transform: translateZ(-40px);
}

/* Orbital Rings */
.orbit-ring {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  transform-style: preserve-3d;
}

.orbit-ring-outer {
  width: 296px;
  height: 296px;
  border: 1.5px solid rgba(0, 140, 255, 0.25);
  transform: rotateX(72deg) rotateY(-16deg);
  animation: orbitSpinOuter 18s linear infinite;
}

.orbit-ring-inner {
  width: 244px;
  height: 244px;
  border: 1px dashed rgba(0, 98, 255, 0.22);
  transform: rotateX(68deg) rotateY(18deg);
  animation: orbitSpinInner 14s linear infinite reverse;
}

.orbit-pulse-dot {
  position: absolute;
  top: -4px;
  left: 50%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  border-radius: 50%;
  background: #00c2ff;
  box-shadow: 0 0 10px rgba(0, 194, 255, 0.75);
}

@keyframes orbitSpinOuter {
  from { transform: rotateX(72deg) rotateY(-16deg) rotateZ(0deg); }
  to { transform: rotateX(72deg) rotateY(-16deg) rotateZ(360deg); }
}

@keyframes orbitSpinInner {
  from { transform: rotateX(68deg) rotateY(18deg) rotateZ(0deg); }
  to { transform: rotateX(68deg) rotateY(18deg) rotateZ(360deg); }
}

/* 3D Laptop Assembly */
.laptop-3d-assembly {
  position: relative;
  transform-style: preserve-3d;
  transform: rotateY(-18deg) rotateX(6deg);
  animation: laptopFloat 5.5s ease-in-out infinite;
}

@keyframes laptopFloat {
  0%, 100% { transform: rotateY(-18deg) rotateX(6deg) translateY(0px); }
  50% { transform: rotateY(-15deg) rotateX(8deg) translateY(-7px); }
}

.laptop-lid {
  position: relative;
  width: 176px;
  height: 118px;
  padding: 8px;
  border-radius: 14px 14px 4px 4px;
  background: linear-gradient(145deg, #ffffff 0%, #e2e8f0 100%);
  border: 1.5px solid rgba(255, 255, 255, 0.95);
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 1),
    0 18px 34px -10px rgba(15, 34, 74, 0.16);
  transform: rotateX(-8deg);
  transform-origin: bottom center;
}

.laptop-camera-dot {
  position: absolute;
  top: 4px;
  left: 50%;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 50%;
  background: #94a3b8;
}

.laptop-screen {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 8px;
  background: linear-gradient(160deg, #ffffff 0%, #f1f6ff 100%);
  border: 1px solid rgba(0, 98, 255, 0.1);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.laptop-screen-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 45%, rgba(0, 98, 255, 0.1) 0%, transparent 68%);
}

.laptop-brand-chevron {
  position: relative;
  z-index: 1;
  filter: drop-shadow(0 4px 10px rgba(0, 98, 255, 0.22));
  animation: chevronPulse 3.6s ease-in-out infinite;
}

@keyframes chevronPulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.06); }
}

.laptop-base {
  width: 196px;
  height: 86px;
  margin-left: -10px;
  padding: 10px 16px 8px;
  border-radius: 4px 4px 14px 14px;
  background: linear-gradient(180deg, #f8fafc 0%, #cbd5e1 100%);
  border: 1px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 12px 24px -6px rgba(15, 34, 74, 0.2);
  transform: rotateX(68deg);
  transform-origin: top center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.laptop-keyboard-grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
}

.laptop-key {
  height: 8px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.85);
  box-shadow: 0 1px 1px rgba(15, 34, 74, 0.1);
}

.laptop-trackpad {
  width: 52px;
  height: 22px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.25);
}

/* Floating 3D Glass Nodes */
.float-3d-node {
  position: absolute;
  transform-style: preserve-3d;
}

.node-mail {
  left: 16px;
  bottom: 34px;
  transform: translateZ(56px);
  animation: floatMail 4.8s ease-in-out infinite;
}

@keyframes floatMail {
  0%, 100% { transform: translateZ(56px) translateY(0px) rotate(-6deg); }
  50% { transform: translateZ(64px) translateY(-10px) rotate(-2deg); }
}

.node-glass-card {
  width: 58px;
  height: 58px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1.5px solid rgba(255, 255, 255, 0.95);
  box-shadow: 0 14px 28px -6px rgba(0, 98, 255, 0.18), 0 4px 10px rgba(7, 14, 36, 0.06);
  display: grid;
  place-items: center;
}

.node-chat {
  right: 22px;
  top: 20px;
  transform: translateZ(44px);
  animation: floatChat 5.2s ease-in-out infinite 0.6s;
}

@keyframes floatChat {
  0%, 100% { transform: translateZ(44px) translateY(0px) rotate(4deg); }
  50% { transform: translateZ(54px) translateY(-9px) rotate(8deg); }
}

.node-chat-bubble {
  width: 66px;
  height: 44px;
  border-radius: 14px 14px 14px 4px;
  background: linear-gradient(135deg, #60a5fa 0%, #2563eb 100%);
  border: 1.5px solid rgba(255, 255, 255, 0.5);
  box-shadow: 0 14px 28px -6px rgba(37, 99, 235, 0.36);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.chat-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ffffff;
  animation: chatTyping 1.6s ease-in-out infinite;
}

.chat-dot.d2 { animation-delay: 0.2s; }
.chat-dot.d3 { animation-delay: 0.4s; }

@keyframes chatTyping {
  0%, 100% { opacity: 0.45; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(-3px); }
}

.node-phone {
  right: 12px;
  bottom: 42px;
  transform: translateZ(72px);
  animation: floatPhone 4.4s ease-in-out infinite 1.1s;
}

@keyframes floatPhone {
  0%, 100% { transform: translateZ(72px) translateY(0px) scale(1); }
  50% { transform: translateZ(84px) translateY(-8px) scale(1.04); }
}

.node-phone-disc {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: linear-gradient(135deg, #38bdf8 0%, #0062ff 100%);
  border: 2px solid rgba(255, 255, 255, 0.75);
  box-shadow: 0 16px 32px -6px rgba(0, 98, 255, 0.4);
  display: grid;
  place-items: center;
}

@media (max-width: 640px) {
  .contact-3d-stage {
    height: 240px;
  }
  .scene-3d-rig {
    transform: scale(0.84) !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  .orbit-ring-outer,
  .orbit-ring-inner,
  .laptop-3d-assembly,
  .laptop-brand-chevron,
  .node-mail,
  .node-chat,
  .chat-dot,
  .node-phone {
    animation: none !important;
  }
}
</style>
