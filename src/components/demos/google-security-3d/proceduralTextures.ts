import * as THREE from 'three'

export interface StudioTexturePack {
  employeeScreen: THREE.CanvasTexture
  hackerScreen: THREE.CanvasTexture
  devScreen: THREE.CanvasTexture
  motherboard: THREE.CanvasTexture
  titanChip: THREE.CanvasTexture
  encryptedDrive: THREE.CanvasTexture
  corrugatedSafe: THREE.CanvasTexture
  corrugatedBreach: THREE.CanvasTexture
  vaultDoor: THREE.CanvasTexture
  dcFloor: THREE.CanvasTexture
}

let cachedPack: StudioTexturePack | null = null

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts?: { repeat?: [number, number]; srgb?: boolean },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  if (opts?.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  tex.anisotropy = 8
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(opts.repeat[0], opts.repeat[1])
  }
  tex.needsUpdate = true
  return tex
}

function createEmployeeScreen(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320)
  // Sleek dark Workspace / BeyondCorp verified portal UI
  const bg = ctx.createLinearGradient(0, 0, 512, 320)
  bg.addColorStop(0, '#041b1a')
  bg.addColorStop(1, '#082f49')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 320)

  // Top browser chrome bar
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, 512, 34)
  ;['#ef4444', '#f59e0b', '#10b981'].forEach((col, i) => {
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(20 + i * 16, 17, 4.5, 0, Math.PI * 2)
    ctx.fill()
  })
  // HTTPS URL pill
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(80, 7, 350, 20)
  ctx.fillStyle = '#34d399'
  ctx.font = 'bold 12px monospace'
  ctx.fillText('LOCK  https://corp.google.internal / beyondcorp', 92, 21)

  // Left sidebar app icons
  ctx.fillStyle = '#0b1e2d'
  ctx.fillRect(0, 34, 96, 286)
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i === 0 ? '#0d9488' : '#1e3a5f'
    ctx.fillRect(14, 52 + i * 44, 68, 28)
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(22, 62 + i * 44, 42, 7)
  }

  // Main BeyondCorp Verified Hero Card
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)'
  ctx.strokeStyle = '#10b981'
  ctx.lineWidth = 2.5
  ctx.fillRect(116, 52, 374, 118)
  ctx.strokeRect(116, 52, 374, 118)

  // Green checkmark shield circle
  ctx.fillStyle = '#10b981'
  ctx.beginPath()
  ctx.arc(160, 110, 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#022c22'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(148, 110)
  ctx.lineTo(157, 120)
  ctx.lineTo(175, 98)
  ctx.stroke()

  ctx.fillStyle = '#ecfdf5'
  ctx.font = 'bold 21px sans-serif'
  ctx.fillText('BeyondCorp ACCESS GRANTED', 202, 95)
  ctx.fillStyle = '#6ee7b7'
  ctx.font = '14px monospace'
  ctx.fillText('Device Cert: Managed OS v14.7 OK', 202, 122)
  ctx.fillText('Hardware Key: Titan FIDO2 Verified', 202, 145)

  // Bottom live telemetry bars
  for (let i = 0; i < 3; i++) {
    const x = 116 + i * 128
    ctx.fillStyle = '#0f293a'
    ctx.fillRect(x, 190, 118, 108)
    ctx.strokeStyle = '#1e4e68'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x, 190, 118, 108)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(x + 12, 206, 56, 8)
    for (let b = 0; b < 5; b++) {
      const bh = 22 + ((i * 19 + b * 17) % 44)
      ctx.fillStyle = b % 2 === 0 ? '#14b8a6' : '#38bdf8'
      ctx.fillRect(x + 14 + b * 18, 286 - bh, 11, bh)
    }
  }
  return finalizeTexture(c)
}

function createHackerScreen(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320)
  ctx.fillStyle = '#120408'
  ctx.fillRect(0, 0, 512, 320)

  // Subtle red CRT grid
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.14)'
  ctx.lineWidth = 1
  for (let x = 0; x < 512; x += 24) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 320)
    ctx.stroke()
  }
  for (let y = 0; y < 320; y += 24) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(512, y)
    ctx.stroke()
  }

  // Red terminal header
  ctx.fillStyle = '#450a0a'
  ctx.fillRect(0, 0, 512, 32)
  ctx.fillStyle = '#fca5a5'
  ctx.font = 'bold 14px monospace'
  ctx.fillText('root@kali-botnet:~# ./flood_and_stuff.sh --target gfe', 14, 21)

  // Attack log lines
  const lines = [
    '[+] Spawning 48,000 botnet threads -> SYN/HTTP2 FLOOD',
    '[!] GFE EDGE ABSORBING TRAFFIC ... 99.98% DROPPED',
    '[+] Trying leaked_creds.txt (admin@corp : P@ssw0rd!)',
    '[X] HTTP 403 FORBIDDEN - MISSING DEVICE CERT',
    '[X] FIDO2 TITAN CHALLENGE FAILED (PHISH BLOCKED)',
    '[!] RETRYING PROXY ROTATION 185.220.x.x ... DENIED',
    '[X] CONNECTION RESET BY BEYOND_CORP_PROXY',
  ]
  lines.forEach((line, idx) => {
    ctx.fillStyle = line.startsWith('[X]') ? '#f87171' : line.startsWith('[!]') ? '#fbbf24' : '#fda4af'
    ctx.font = '13px monospace'
    ctx.fillText(line, 16, 62 + idx * 24)
  })

  // Big red BLOCKED stamp box
  ctx.fillStyle = 'rgba(220, 38, 38, 0.25)'
  ctx.strokeStyle = '#ef4444'
  ctx.lineWidth = 3
  ctx.fillRect(28, 232, 456, 66)
  ctx.strokeRect(28, 232, 456, 66)
  ctx.fillStyle = '#fecaca'
  ctx.font = 'bold 26px monospace'
  ctx.fillText('ACCESS DENIED :: 403 BLOCKED', 48, 274)

  return finalizeTexture(c)
}

function createDevScreen(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320)
  ctx.fillStyle = '#0a1224'
  ctx.fillRect(0, 0, 512, 320)

  // IDE header
  ctx.fillStyle = '#111d38'
  ctx.fillRect(0, 0, 512, 34)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 13px monospace'
  ctx.fillText('Critique PR #8492  |  SLSA L3 Hermetic Build', 16, 22)

  // Code editor lines
  const colors = ['#38bdf8', '#a78bfa', '#34d399', '#f8fafc', '#fbbf24']
  for (let i = 0; i < 11; i++) {
    ctx.fillStyle = '#334155'
    ctx.font = '12px monospace'
    ctx.fillText(String(i + 1).padStart(2, '0'), 14, 58 + i * 22)
    const indent = (i % 3) * 16
    ctx.fillStyle = colors[i % colors.length]
    ctx.fillRect(46 + indent, 48 + i * 22, 64 + ((i * 37) % 120), 9)
    ctx.fillStyle = '#64748b'
    ctx.fillRect(120 + indent + ((i * 23) % 70), 48 + i * 22, 55, 9)
  }

  // Right PR review approval box
  ctx.fillStyle = '#0d233a'
  ctx.strokeStyle = '#0ea5e9'
  ctx.lineWidth = 2
  ctx.fillRect(324, 48, 172, 248)
  ctx.strokeRect(324, 48, 172, 248)

  ctx.fillStyle = '#7dd3fc'
  ctx.font = 'bold 14px sans-serif'
  ctx.fillText('BAB ATTESTATION', 340, 76)
  ctx.fillStyle = '#34d399'
  ctx.font = 'bold 13px monospace'
  ctx.fillText('[OK] 2/2 LGTM', 340, 112)
  ctx.fillText('[OK] Hermetic CI', 340, 140)
  ctx.fillText('[OK] SHA256 Sign', 340, 168)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(340, 210, 140, 42)
  ctx.fillStyle = '#082f49'
  ctx.font = 'bold 15px monospace'
  ctx.fillText('DEPLOY READY', 355, 237)

  return finalizeTexture(c)
}

function createMotherboard(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  // Deep server PCB green-slate
  ctx.fillStyle = '#072a28'
  ctx.fillRect(0, 0, 512, 512)

  // Subtle fiberglass weave
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.08)'
  ctx.lineWidth = 1
  for (let i = 0; i < 512; i += 8) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }

  // Gold copper PCB circuit bus traces
  ctx.strokeStyle = '#ca8a04'
  ctx.lineWidth = 2.5
  for (let i = 0; i < 18; i++) {
    const y = 32 + i * 26
    ctx.beginPath()
    ctx.moveTo(16, y)
    ctx.lineTo(140 + (i % 4) * 28, y)
    ctx.lineTo(170 + (i % 4) * 28, y + 18)
    ctx.lineTo(496, y + 18)
    ctx.stroke()
  }

  // Cyan high-speed PCIe lanes
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)'
  ctx.lineWidth = 2
  for (let i = 0; i < 10; i++) {
    const x = 60 + i * 44
    ctx.beginPath()
    ctx.moveTo(x, 20)
    ctx.lineTo(x, 210)
    ctx.lineTo(x + 22, 232)
    ctx.lineTo(x + 22, 492)
    ctx.stroke()
  }

  // Gold solder vias & SMD pads
  for (let x = 36; x < 490; x += 48) {
    for (let y = 36; y < 490; y += 48) {
      ctx.fillStyle = '#eab308'
      ctx.beginPath()
      ctx.arc(x, y, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#041c1b'
      ctx.beginPath()
      ctx.arc(x, y, 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Silkscreen border
  ctx.strokeStyle = '#5eead4'
  ctx.lineWidth = 3
  ctx.strokeRect(10, 10, 492, 492)
  ctx.fillStyle = '#99f6e4'
  ctx.font = 'bold 16px monospace'
  ctx.fillText('GOOGLE BORG CUSTOM SERVER PCB :: REV 9.4', 26, 486)

  return finalizeTexture(c)
}

function createTitanChip(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  // Brushed dark silicon / ceramic package
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0, '#1e293b')
  grad.addColorStop(0.5, '#0f172a')
  grad.addColorStop(1, '#334155')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Inner metallic die border
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 4
  ctx.strokeRect(18, 18, 220, 220)
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2
  ctx.strokeRect(30, 30, 196, 196)

  // Pin 1 golden triangle indicator
  ctx.fillStyle = '#fbbf24'
  ctx.beginPath()
  ctx.moveTo(36, 36)
  ctx.lineTo(62, 36)
  ctx.lineTo(36, 62)
  ctx.closePath()
  ctx.fill()

  // Laser-etched TITAN lettering
  ctx.fillStyle = '#e0f2fe'
  ctx.font = 'bold 42px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('TITAN', 128, 122)

  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 16px monospace'
  ctx.fillText('ROOT OF TRUST', 128, 154)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '13px monospace'
  ctx.fillText('VERIFIED BOOT :: RoT', 128, 184)
  ctx.fillText('G-HSM-2026-SIG', 128, 206)

  return finalizeTexture(c)
}

function createEncryptedDrive(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256)
  // Brushed gunmetal aluminum drive top casing
  const grad = ctx.createLinearGradient(0, 0, 512, 256)
  grad.addColorStop(0, '#1e293b')
  grad.addColorStop(0.5, '#334155')
  grad.addColorStop(1, '#0f172a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 256)

  // Brushed grain streaks
  ctx.fillStyle = 'rgba(255,255,255,0.035)'
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 512, 1)
  }

  // Enterprise label sticker
  ctx.fillStyle = '#091526'
  ctx.fillRect(24, 24, 464, 208)
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = 3
  ctx.strokeRect(24, 24, 464, 208)

  // Top amber warning stripe
  ctx.fillStyle = '#b45309'
  ctx.fillRect(24, 24, 464, 40)
  ctx.fillStyle = '#fef3c7'
  ctx.font = 'bold 20px monospace'
  ctx.fillText('AES-256-GCM SHARD :: NO KEY ON DISK', 40, 51)

  // Dense ciphertext hex dump
  ctx.fillStyle = '#34d399'
  ctx.font = '15px monospace'
  const hexRows = [
    '9F 4A E1 7C B0 22 D8 5E 1A 93 C4 0F 6B 82',
    '3C 71 0A F4 E9 55 18 6D A2 4F 90 B7 2E C1',
    'D4 8B 29 6E 05 F1 A8 33 7C E0 59 12 4A 8F',
    '72 C5 1F 98 E3 40 B6 0D 84 6A F2 39 51 BC',
  ]
  hexRows.forEach((row, idx) => {
    ctx.fillText(row, 40, 102 + idx * 30)
  })

  return finalizeTexture(c)
}

function createCorrugatedContainer(breached: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256)
  ctx.fillStyle = breached ? '#451218' : '#083b3a'
  ctx.fillRect(0, 0, 512, 256)

  // Corrugated steel vertical ribs (shading strips)
  for (let x = 0; x < 512; x += 24) {
    const g = ctx.createLinearGradient(x, 0, x + 24, 0)
    if (breached) {
      g.addColorStop(0, '#7f1d1d')
      g.addColorStop(0.35, '#b91c1c')
      g.addColorStop(0.7, '#450a0a')
      g.addColorStop(1, '#7f1d1d')
    } else {
      g.addColorStop(0, '#0f766e')
      g.addColorStop(0.35, '#14b8a6')
      g.addColorStop(0.7, '#064e3b')
      g.addColorStop(1, '#0f766e')
    }
    ctx.fillStyle = g
    ctx.fillRect(x, 18, 22, 220)
  }

  // Heavy top & bottom structural steel beams
  ctx.fillStyle = breached ? '#2b090e' : '#042f2e'
  ctx.fillRect(0, 0, 512, 22)
  ctx.fillRect(0, 234, 512, 22)

  // Stenciled container pod badge
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)'
  ctx.fillRect(112, 86, 288, 84)
  ctx.strokeStyle = breached ? '#f59e0b' : '#5eead4'
  ctx.lineWidth = 3
  ctx.strokeRect(112, 86, 288, 84)

  ctx.fillStyle = breached ? '#fde68a' : '#ccfbf1'
  ctx.font = 'bold 26px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(breached ? 'POD-A [BREACH]' : 'POD-B [CORE]', 256, 124)
  ctx.font = '15px monospace'
  ctx.fillStyle = breached ? '#fca5a5' : '#6ee7b7'
  ctx.fillText(breached ? 'gVisor LOCKED' : 'ALTS + EUC OK', 256, 152)

  return finalizeTexture(c)
}

function createVaultDoor(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  const rad = ctx.createRadialGradient(128, 128, 18, 128, 128, 128)
  rad.addColorStop(0, '#475569')
  rad.addColorStop(0.7, '#1e293b')
  rad.addColorStop(1, '#0f172a')
  ctx.fillStyle = rad
  ctx.fillRect(0, 0, 256, 256)

  // Concentric steel vault rings
  ;[112, 92, 68].forEach((r, idx) => {
    ctx.strokeStyle = idx === 1 ? '#38bdf8' : '#64748b'
    ctx.lineWidth = idx === 1 ? 3 : 2
    ctx.beginPath()
    ctx.arc(128, 128, r, 0, Math.PI * 2)
    ctx.stroke()
  })

  // Degree dial ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    const r1 = i % 3 === 0 ? 74 : 80
    const r2 = 88
    ctx.strokeStyle = i % 3 === 0 ? '#7dd3fc' : '#94a3b8'
    ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.5
    ctx.beginPath()
    ctx.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1)
    ctx.lineTo(128 + Math.cos(a) * r2, 128 + Math.sin(a) * r2)
    ctx.stroke()
  }

  // Perimeter bolts
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    ctx.fillStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.arc(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102, 4, 0, Math.PI * 2)
    ctx.fill()
  }

  return finalizeTexture(c)
}

function createDcFloor(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  ctx.fillStyle = '#071120'
  ctx.fillRect(0, 0, 512, 512)

  // Raised data center floor tile borders
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, 510, 510)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(256, 0)
  ctx.lineTo(256, 512)
  ctx.moveTo(0, 256)
  ctx.lineTo(512, 256)
  ctx.stroke()

  // Subtle airflow vent dots in tile center
  ctx.fillStyle = 'rgba(30, 58, 95, 0.35)'
  for (let x = 44; x < 480; x += 32) {
    for (let y = 44; y < 480; y += 32) {
      if ((x > 220 && x < 292) || (y > 220 && y < 292)) continue
      ctx.fillRect(x, y, 4, 4)
    }
  }

  // Corner alignment crosshairs
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.35)'
  ctx.lineWidth = 2
  ;[[24, 24], [488, 24], [24, 488], [488, 488]].forEach(([cx, cy]) => {
    ctx.beginPath()
    ctx.moveTo(cx - 8, cy)
    ctx.lineTo(cx + 8, cy)
    ctx.moveTo(cx, cy - 8)
    ctx.lineTo(cx, cy + 8)
    ctx.stroke()
  })

  return finalizeTexture(c, { repeat: [12, 8] })
}

export function getStudioTextures(): StudioTexturePack {
  if (!cachedPack) {
    cachedPack = {
      employeeScreen: createEmployeeScreen(),
      hackerScreen: createHackerScreen(),
      devScreen: createDevScreen(),
      motherboard: createMotherboard(),
      titanChip: createTitanChip(),
      encryptedDrive: createEncryptedDrive(),
      corrugatedSafe: createCorrugatedContainer(false),
      corrugatedBreach: createCorrugatedContainer(true),
      vaultDoor: createVaultDoor(),
      dcFloor: createDcFloor(),
    }
  }
  return cachedPack
}
