// The mail plane herself, drawn in screen space: a cream-and-crimson
// high-wing bush plane on skis, seen from the chase camera, and the lit
// instrument panel seen from the cockpit camera. All vector shapes, no images.

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Chase view: plane centred at (cx, cy), `scale` px per metre-ish, banked by
// roll and pitched by pitch. `t` drives the propeller and blinking lights.
export function drawMailPlane(ctx, cx, cy, scale, roll, pitch, t, throttle) {
  ctx.save();
  ctx.translate(cx, cy + pitch * scale * 1.6);
  ctx.rotate(roll * 0.72);
  ctx.scale(scale, scale);
  const S = 1; // local units: wingspan is about 11

  // Soft shadow blob of exhaust puffs trailing from the cowling.
  for (let i = 0; i < 5; i++) {
    const ph = (t * 2.2 + i / 5) % 1;
    ctx.globalAlpha = 0.16 * (1 - ph) * (0.4 + throttle);
    ellipse(ctx, 0.55 + ph * 0.7, 0.55 + ph * 1.5, 0.22 + ph * 0.5, 0.16 + ph * 0.34, '#cfe4ff');
  }
  ctx.globalAlpha = 1;

  // Main wing (high wing, slight dihedral), cream top with crimson tips.
  poly(ctx, [[-4.7, -0.95], [-1.1, -1.42], [1.1, -1.42], [4.7, -0.95], [4.45, -0.48], [1.0, -0.92], [-1.0, -0.92], [-4.45, -0.48]], '#e8ddc4');
  poly(ctx, [[-4.7, -0.95], [-3.6, -1.08], [-3.45, -0.6], [-4.45, -0.48]], '#b03a3a');
  poly(ctx, [[4.7, -0.95], [3.6, -1.08], [3.45, -0.6], [4.45, -0.48]], '#b03a3a');
  // Wing shading and aileron lines.
  poly(ctx, [[-4.45, -0.48], [4.45, -0.48], [4.3, -0.3], [-4.3, -0.3]], '#cbbd9c');
  ctx.strokeStyle = 'rgba(90,70,50,0.55)';
  ctx.lineWidth = 0.045;
  for (const sx of [-3.4, -2.2, 2.2, 3.4]) {
    ctx.beginPath(); ctx.moveTo(sx, -1.12); ctx.lineTo(sx, -0.5); ctx.stroke();
  }
  // Struts down to the fuselage.
  ctx.strokeStyle = '#7a4a3a';
  ctx.lineWidth = 0.11;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 2.6, -0.62); ctx.lineTo(sx * 0.62, 0.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * 2.6, -0.62); ctx.lineTo(sx * 0.5, 0.15); ctx.stroke();
  }

  // Fuselage tapering away to the nose, with a crimson cheatline.
  poly(ctx, [[-0.78, -0.9], [0.78, -0.9], [0.95, 0.9], [0.55, 1.85], [-0.55, 1.85], [-0.95, 0.9]], '#f0e6cf');
  poly(ctx, [[-0.78, -0.9], [0, -0.9], [0, 1.85], [-0.55, 1.85], [-0.95, 0.9]], '#e2d4b4');
  poly(ctx, [[-0.9, 0.55], [0.9, 0.55], [0.82, 0.95], [-0.82, 0.95]], '#b03a3a');
  // Cabin windows glowing warm.
  poly(ctx, [[-0.72, -0.78], [-0.12, -0.78], [-0.12, -0.18], [-0.8, -0.18]], '#ffd98a');
  poly(ctx, [[0.72, -0.78], [0.12, -0.78], [0.12, -0.18], [0.8, -0.18]], '#ffce6e');
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = 0.06;
  ctx.strokeRect(-0.72, -0.78, 0.6, 0.6);
  ctx.strokeRect(0.12, -0.78, 0.6, 0.6);

  // Tailplane and fin with the envelope badge.
  poly(ctx, [[-2.3, 1.55], [2.3, 1.55], [2.05, 1.95], [-2.05, 1.95]], '#e8ddc4');
  poly(ctx, [[-2.3, 1.55], [-1.55, 1.55], [-1.45, 1.95], [-2.05, 1.95]], '#b03a3a');
  poly(ctx, [[2.3, 1.55], [1.55, 1.55], [1.45, 1.95], [2.05, 1.95]], '#b03a3a');
  poly(ctx, [[-0.16, 0.55], [0.16, 0.55], [0.13, 2.0], [-0.13, 2.0]], '#b03a3a');
  ctx.fillStyle = '#fff6e0';
  ctx.fillRect(-0.11, 1.28, 0.22, 0.15);
  ctx.strokeStyle = '#8a2f2f';
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.moveTo(-0.11, 1.28); ctx.lineTo(0, 1.37); ctx.lineTo(0.11, 1.28);
  ctx.stroke();

  // Skis and legs.
  ctx.strokeStyle = '#4a3a30';
  ctx.lineWidth = 0.12;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 0.55, 0.95); ctx.lineTo(sx * 0.95, 1.95); ctx.stroke();
    poly(ctx, [[sx * 0.95 - 0.5, 2.02], [sx * 0.95 + 0.62, 2.02], [sx * 0.95 + 0.78, 1.86], [sx * 0.95 + 0.55, 1.92], [sx * 0.95 - 0.5, 1.92]], '#6b4a35');
  }

  // Landing-light beam spilling ahead of the nose into the polar dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createLinearGradient(0, -1.1, 0, -6.4);
  beam.addColorStop(0, `rgba(255,238,190,${0.16 + throttle * 0.1})`);
  beam.addColorStop(1, 'rgba(255,238,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-0.32, -1.05); ctx.lineTo(0.32, -1.05);
  ctx.lineTo(1.7, -6.4); ctx.lineTo(-1.7, -6.4);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Propeller blur: a translucent disc with two ghost blades sweeping it,
  // faster and fainter the harder the engine works.
  ctx.save();
  ctx.translate(0, -1.02);
  ctx.globalAlpha = 0.2;
  ellipse(ctx, 0, 0, 1.62, 0.4, '#dfe9f5');
  ctx.globalAlpha = 0.13;
  ellipse(ctx, 0, 0, 1.62, 0.4, '#ffffff');
  ctx.strokeStyle = 'rgba(230,242,255,0.5)';
  ctx.lineWidth = 0.05;
  ctx.beginPath(); ctx.ellipse(0, 0, 1.62, 0.4, 0, 0, Math.PI * 2); ctx.stroke();
  for (let b = 0; b < 2; b++) {
    ctx.save();
    ctx.rotate(Math.sin(t * (34 + throttle * 30) + b * Math.PI) * 0.16);
    ctx.globalAlpha = 0.42;
    ellipse(ctx, 0, 0, 1.56, 0.09, '#8fa8c0');
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ellipse(ctx, 0, 0, 0.2, 0.13, '#b03a3a'); // spinner
  ctx.restore();
  ctx.globalAlpha = 1;

  // Navigation lights: red left, green right, white tail strobe.
  const blink = (t % 1.2) < 0.12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.4;
  ellipse(ctx, -4.65, -0.72, 0.42, 0.42, '#ff4444');
  ellipse(ctx, 4.65, -0.72, 0.42, 0.42, '#33ff88');
  ctx.restore();
  ellipse(ctx, -4.65, -0.72, 0.14, 0.14, '#ff6666');
  ellipse(ctx, 4.65, -0.72, 0.14, 0.14, '#66ffaa');
  if (blink) {
    ctx.globalAlpha = 0.85;
    ellipse(ctx, 0, 1.98, 0.3, 0.3, '#ffffff');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  void S;
}

// Cockpit view: glareshield, windshield pillars and a panel of lit gauges
// whose needles read the real flight state.
export function drawCockpit(ctx, W, H, s, t) {
  const panelY = H * 0.74;
  // Windshield pillars.
  poly(ctx, [[0, 0], [W * 0.07, 0], [W * 0.16, panelY], [0, panelY]], '#2a2118');
  poly(ctx, [[W, 0], [W * 0.93, 0], [W * 0.84, panelY], [W, panelY]], '#2a2118');
  poly(ctx, [[W * 0.492, 0], [W * 0.508, 0], [W * 0.506, panelY * 0.34], [W * 0.494, panelY * 0.34]], '#2a2118');
  // Propeller blur arc across the top of the windshield.
  ctx.save();
  ctx.globalAlpha = 0.13 + Math.sin(t * 47) * 0.03;
  ctx.beginPath();
  ctx.ellipse(W / 2, H * 0.34, W * 0.3, H * 0.3, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.lineWidth = H * 0.05;
  ctx.strokeStyle = '#e8f2ff';
  ctx.stroke();
  ctx.restore();

  // Panel with a leather glareshield lip.
  const grad = ctx.createLinearGradient(0, panelY, 0, H);
  grad.addColorStop(0, '#3d2f22');
  grad.addColorStop(0.12, '#241b12');
  grad.addColorStop(1, '#171008');
  ctx.fillStyle = grad;
  ctx.fillRect(0, panelY, W, H - panelY);
  ctx.fillStyle = '#54402c';
  ctx.fillRect(0, panelY, W, 7);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `600 ${Math.round(H * 0.02)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('AURORA MAIL RUNNER · POLAR POST', W / 2, panelY + H * 0.035);

  const gauge = (x, y, r, label, frac, value) => {
    ellipse(ctx, x, y, r, r, '#0d141f');
    ctx.strokeStyle = '#c8a86a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = i % 5 === 0 ? '#ffe9b0' : '#7d8aa0';
      ctx.lineWidth = i % 5 === 0 ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp01(frac) * Math.PI * 1.5;
    ctx.strokeStyle = '#ff5a4a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78);
    ctx.stroke();
    ellipse(ctx, x, y, r * 0.09, r * 0.09, '#e8d9b0');
    ctx.fillStyle = '#ffe9b0';
    ctx.font = `700 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
    ctx.fillText(value, x, y + r * 0.52);
    ctx.fillStyle = '#9fb4c8';
    ctx.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
    ctx.fillText(label, x, y + r * 1.28);
  };

  const gy = panelY + H * 0.135;
  const gr = H * 0.064;
  gauge(W * 0.345, gy, gr, 'AIRSPEED kt', s.speed / 100, String(Math.round(s.speed * 1.94)));
  gauge(W * 0.445, gy, gr, 'ALTITUDE ft', (s.pos.y % 300) / 300, String(Math.round(s.pos.y * 3.28)));
  // Artificial horizon in the middle.
  const hx = W * 0.545, hy = gy, hr = gr;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-s.roll);
  ctx.fillStyle = '#274b73';
  ctx.fillRect(-hr * 1.4, -hr * 1.4 + s.pitch * hr * 1.6, hr * 2.8, hr * 1.4);
  ctx.fillStyle = '#6b4a35';
  ctx.fillRect(-hr * 1.4, s.pitch * hr * 1.6, hr * 2.8, hr * 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-hr * 1.4, s.pitch * hr * 1.6 - 1.5, hr * 2.8, 3);
  ctx.restore();
  ctx.strokeStyle = '#c8a86a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.55, hy); ctx.lineTo(hx - hr * 0.16, hy);
  ctx.lineTo(hx, hy + hr * 0.14); ctx.lineTo(hx + hr * 0.16, hy);
  ctx.lineTo(hx + hr * 0.55, hy);
  ctx.stroke();
  ctx.fillStyle = '#9fb4c8';
  ctx.font = `600 ${Math.round(gr * 0.24)}px system-ui, sans-serif`;
  ctx.fillText('ATTITUDE', hx, hy + hr * 1.28);

  gauge(W * 0.645, gy, gr, 'FUEL %', s.fuel / 100, String(Math.round(s.fuel)));
  gauge(W * 0.745, gy, gr, 'THROTTLE', s.throttle, Math.round(s.throttle * 100) + '%');

  // Yoke, turning with the bank, low in the frame.
  ctx.save();
  ctx.translate(W / 2, H * 1.09);
  ctx.rotate(s.roll * 0.8);
  ctx.strokeStyle = 'rgba(18,12,6,0.9)';
  ctx.lineWidth = H * 0.02;
  ctx.beginPath();
  ctx.arc(0, 0, W * 0.062, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.restore();
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
