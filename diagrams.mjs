export function drawDiagram(canvas, [type, ...labels], ink, accent) {
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.font = 'bold 11px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  function line(points, color = accent, width = 2) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  function text(label, x, y, color = ink, maxWidth = 240) {
    ctx.fillStyle = color;
    ctx.fillText(label, x, y, maxWidth);
  }

  function arrow(x, y, x2, y2) {
    const a = Math.atan2(y2 - y, x2 - x);
    line([[x, y], [x2, y2]]);
    line([[x2 - 7 * Math.cos(a - .5), y2 - 7 * Math.sin(a - .5)], [x2, y2],
      [x2 - 7 * Math.cos(a + .5), y2 - 7 * Math.sin(a + .5)]]);
  }

  function circle(x, y, radius, color, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (fill) ctx.fill();
    else ctx.stroke();
  }

  if (type === 'flow') {
    labels.forEach((label, i) => {
      const center = 52 + i * 88;
      ctx.fillStyle = accent + '24';
      ctx.fillRect(center - 40, 34, 80, 34);
      text(label, center, 51, ink, 73);
      if (i < 2) arrow(center + 39, 51, center + 49, 51);
    });
  } else if (type === 'bars') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < 3 ? accent : accent + '25';
      ctx.fillRect(69 + i * 38, 20, 36, 35);
    }
    text(labels[0], 140, 73);
  } else if (type === 'triangle') {
    line([[83, 79], [208, 79], [208, 19]], accent + 'a0');
    arrow(83, 79, 208, 19);
    line([[198, 79], [198, 69], [208, 69]], accent + 'a0', 1);
    text('θ', 113, 69);
    text('x', 145, 89);
    text('y', 224, 50);
  } else if (type === 'force') {
    ctx.fillStyle = accent + '35';
    ctx.fillRect(116, 38, 48, 27);
    arrow(140, 38, 140, 11);
    arrow(140, 65, 140, 94);
    arrow(164, 51, 221, 51);
    text(labels[0], 155, 16);
    text(labels[1], 157, 85);
    text(labels[2], 217, 36);
  } else if (type === 'circuit') {
    line([[66, 39], [66, 23], [121, 23], [127, 17], [134, 29], [141, 17], [148, 29], [155, 17],
      [161, 23], [214, 23], [214, 83], [66, 83], [66, 59]]);
    line([[53, 39], [79, 39]]);
    line([[59, 58], [73, 58]]);
    text('V', 48, 49);
    text('R', 140, 44);
    arrow(191, 71, 166, 71);
  } else if (type === 'orbit') {
    circle(142, 50, 35, accent + '90', false);
    circle(142, 50, 9, accent, true);
    circle(177, 50, 4, ink, true);
    arrow(172, 50, 155, 50);
    arrow(177, 44, 177, 13);
    text('gravity', 199, 65);
    text('velocity', 209, 24);
  } else if (type === 'transform') {
    line([[89, 80], [190, 80]], ink + '75', 1);
    line([[139, 9], [139, 90]], ink + '75', 1);
    ctx.fillStyle = accent + '44';
    ctx.fillRect(145, 29, 32, 32);
    ctx.fillStyle = ink + '39';
    ctx.fillRect(88, 42, 32, 32);
    arrow(157, 17, 112, 18);
    text('90°', 133, 30);
  } else if (type === 'trials') {
    const successes = new Set([0, 3, 4, 6, 8, 9, 13, 17, 18, 20, 23]);
    for (let i = 0; i < 24; i++) {
      const hit = successes.has(i);
      circle(69 + i % 8 * 20, 22 + Math.floor(i / 8) * 20, 4.5, hit ? accent : ink + '65', hit);
    }
    text('11 successful trials out of 24', 140, 85);
  } else if (type === 'graph') {
    const [kind] = labels;
    const shapes = {
      line: t => .14 + .72 * t,
      tangent: t => .09 + .8 * t ** 2,
      growth: t => .04 + .86 * t ** 3,
      area: t => .14 + .68 * t,
      euler: t => .84 * Math.exp(-3 * t) + .08,
      wave: t => .49 + .36 * Math.sin(t * Math.PI * 4),
      arc: t => .07 + 2.9 * t * (1 - t),
    };
    const point = (t, y = shapes[kind](t)) => [36 + t * 207, 86 - y * 75];
    line([[36, 13], [36, 86], [247, 86]], ink + '75', 1);
    if (kind === 'area') {
      ctx.fillStyle = accent + '35';
      for (let i = 0; i < 8; i++) {
        const [x, y] = point(i / 8);
        ctx.fillRect(x, y, 24, 86 - y);
      }
    }
    line(Array.from({ length: 61 }, (_, i) => point(i / 60)));
    if (kind === 'tangent') {
      const x = .65;
      line([point(.31, shapes.tangent(x) - .34 * 1.04), point(1, shapes.tangent(x) + .35 * 1.04)], ink + 'a0', 1);
      circle(...point(x), 3, ink, true);
    }
    if (kind === 'arc') {
      for (let i = 0; i <= 7; i++) circle(...point(i / 7), 2.4, ink, true);
    }
    if (kind === 'euler') {
      // y′ = −3y, y(0) = 1. Forward Euler multiplies y by 1 − 3Δt.
      const steps = Array.from({ length: 8 }, (_, i) => point(i / 7, .84 * (1 - 3 / 7) ** i + .08));
      line(steps, ink + 'a0', 1);
      steps.forEach(step => circle(...step, 2.4, ink, true));
    }
  }
}

export function diagramCaption([type, ...labels]) {
  if (type === 'force') return 'Draw every force acting on the box';
  if (type === 'flow') return labels.join(' → ');
  return labels.at(-1);
}
