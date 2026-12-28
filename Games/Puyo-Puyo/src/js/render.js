/**
 * Canvas drawing for the field, next-pair preview, Fever overlays, and transient VFX.
 * Takes a flat list of sprites so the caller can mix settled, falling and popping puyos.
 * Plain script (no bundler) — exposed as window.PuyoRender.
 */
(function (global) {
  'use strict';

  var PALETTE = {
    red: { base: '#ff4d5e', light: '#ffb3ba', dark: '#a80f28', glow: 'rgba(255, 77, 94, 0.75)' },
    green: { base: '#42d45a', light: '#b3f5bc', dark: '#167a2a', glow: 'rgba(66, 212, 90, 0.75)' },
    blue: { base: '#3d9cff', light: '#b0d6ff', dark: '#1049a8', glow: 'rgba(61, 156, 255, 0.75)' },
    yellow: { base: '#ffc824', light: '#fff0a6', dark: '#b37400', glow: 'rgba(255, 200, 36, 0.82)' },
    purple: { base: '#b86bff', light: '#e4c4ff', dark: '#631bb3', glow: 'rgba(184, 107, 255, 0.75)' },
    garbage: { base: '#c9d3e0', light: '#f5f9ff', dark: '#636e7e', glow: 'rgba(210, 224, 242, 0.68)' },
  };

  var COLORS = ['red', 'green', 'blue', 'yellow', 'purple', 'garbage'];
  var PUYO_SPRITES = {};
  var PUYO_IMAGES = {};
  var STAGE_IMAGE = null;

  function loadImageSafe(src) {
    if (typeof Image === 'undefined') return null;
    var img = new Image();
    img.decoding = 'async';
    img._failed = false;
    img.onerror = function () {
      img._failed = true;
    };
    img.src = src;
    return img;
  }

  function isImageReady(img) {
    return Boolean(img && !img._failed && img.complete && img.naturalWidth > 0);
  }

  COLORS.forEach(function (color) {
    PUYO_SPRITES[color] = loadImageSafe('./art/puyo/' + color + '-sprite.png');
    PUYO_IMAGES[color] = loadImageSafe('./art/puyo/' + color + '.jpg');
  });
  STAGE_IMAGE = loadImageSafe('./art/stage-bg.jpg');

  var activeTheme = {
    id: 'classic',
    fieldTop: '#1b1440',
    fieldBottom: '#120d2c',
    fieldTint: 'rgba(18, 13, 44, 0.45)',
    useStageImage: true,
  };

  function setBoardTheme(theme) {
    if (!theme || typeof theme !== 'object') return;
    activeTheme = {
      id: theme.id || 'classic',
      fieldTop: theme.fieldTop || '#1b1440',
      fieldBottom: theme.fieldBottom || '#120d2c',
      fieldTint: theme.fieldTint || 'rgba(18, 13, 44, 0.45)',
      useStageImage: theme.id === 'classic' || theme.useStageImage === true,
    };
  }

  function paletteFor(color) {
    return PALETTE[color] || PALETTE.red;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, outerR, innerR, points, rotation) {
    var rot = rotation || 0;
    var step = Math.PI / points;
    ctx.beginPath();
    for (var i = 0; i < points * 2; i += 1) {
      var r = i % 2 === 0 ? outerR : innerR;
      var angle = rot + i * step - Math.PI / 2;
      var x = cx + Math.cos(angle) * r;
      var y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /**
   * Organic concave jelly bridge between two adjacent same-color puyos.
   * Drawn in Pass 1 beneath all puyo bodies so bridges never overlap neighbor faces.
   */
  function drawConnection(ctx, cx, cy, cell, color, dRow, dCol) {
    var pal = paletteFor(color);
    var x1 = cx;
    var y1 = cy;
    var x2 = cx + dCol * cell;
    var y2 = cy + dRow * cell;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5;
    var isHoriz = Math.abs(dCol) >= Math.abs(dRow);
    var px = isHoriz ? 0 : 1;
    var py = isHoriz ? 1 : 0;
    var endHalf = cell * 0.37;
    var pinchHalf = cell * 0.21;

    ctx.save();
    var grad = ctx.createLinearGradient(
      mx - px * endHalf,
      my - py * endHalf,
      mx + px * endHalf,
      my + py * endHalf
    );
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.36, pal.base);
    grad.addColorStop(1, pal.dark);

    ctx.beginPath();
    ctx.moveTo(x1 + px * endHalf, y1 + py * endHalf);
    ctx.quadraticCurveTo(
      mx + px * pinchHalf,
      my + py * pinchHalf,
      x2 + px * endHalf,
      y2 + py * endHalf
    );
    ctx.lineTo(x2 - px * endHalf, y2 - py * endHalf);
    ctx.quadraticCurveTo(
      mx - px * pinchHalf,
      my - py * pinchHalf,
      x1 - px * endHalf,
      y1 - py * endHalf
    );
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Soft translucent dark membrane edges along the concave waist
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = Math.max(1, cell * 0.045);
    ctx.globalAlpha *= 0.52;
    ctx.beginPath();
    ctx.moveTo(x1 + px * endHalf, y1 + py * endHalf);
    ctx.quadraticCurveTo(
      mx + px * pinchHalf,
      my + py * pinchHalf,
      x2 + px * endHalf,
      y2 + py * endHalf
    );
    ctx.moveTo(x2 - px * endHalf, y2 - py * endHalf);
    ctx.quadraticCurveTo(
      mx - px * pinchHalf,
      my - py * pinchHalf,
      x1 - px * endHalf,
      y1 - py * endHalf
    );
    ctx.stroke();

    // Inner bright specular jelly sheen line
    var sheenShift = -endHalf * 0.32;
    var sheenPinch = -pinchHalf * 0.34;
    var insetX = isHoriz ? (dCol > 0 ? cell * 0.14 : -cell * 0.14) : 0;
    var insetY = isHoriz ? 0 : (dRow > 0 ? cell * 0.14 : -cell * 0.14);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = Math.max(1.5, cell * 0.085);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + px * sheenShift + insetX, y1 + py * sheenShift + insetY);
    ctx.quadraticCurveTo(
      mx + px * sheenPinch,
      my + py * sheenPinch,
      x2 + px * sheenShift - insetX,
      y2 + py * sheenShift - insetY
    );
    ctx.stroke();
    ctx.restore();
  }

  function drawProceduralJelly(ctx, radius, color) {
    var pal = paletteFor(color);

    // Subtle grounded shadow
    ctx.fillStyle = 'rgba(8, 4, 22, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.78, radius * 0.78, radius * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main glossy radial jelly body
    var gradient = ctx.createRadialGradient(
      -radius * 0.34,
      -radius * 0.38,
      radius * 0.1,
      0,
      0,
      radius * 1.06
    );
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.16, pal.light);
    gradient.addColorStop(0.62, pal.base);
    gradient.addColorStop(1, pal.dark);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Internal bottom bounce light (translucent jelly caustics)
    var bounceGrad = ctx.createRadialGradient(
      0,
      radius * 0.55,
      radius * 0.05,
      0,
      radius * 0.5,
      radius * 0.65
    );
    bounceGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
    bounceGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bounceGrad;
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.45, radius * 0.66, radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark rim contour
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = Math.max(1.2, radius * 0.085);
    ctx.globalAlpha *= 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, radius - ctx.lineWidth * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.72);

    // Top-left glossy specular bean + secondary sparkle dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(-radius * 0.34, -radius * 0.44, radius * 0.28, radius * 0.16, -0.58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(-radius * 0.56, -radius * 0.16, radius * 0.075, 0, Math.PI * 2);
    ctx.fill();

    // Extra crystal facet shimmer for garbage/nuisance orbs
    if (color === 'garbage') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(1, radius * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.72, -0.6, 0.9);
      ctx.stroke();
    }
  }

  function drawEyesLocal(ctx, radius) {
    var offsetX = radius * 0.32;
    var offsetY = -radius * 0.04;
    var eyeR = radius * 0.27;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-offsetX, offsetY, eyeR * 0.92, eyeR * 1.06, 0, 0, Math.PI * 2);
    ctx.ellipse(offsetX, offsetY, eyeR * 0.92, eyeR * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(32, 20, 44, 0.35)';
    ctx.lineWidth = Math.max(0.8, radius * 0.04);
    ctx.stroke();

    ctx.fillStyle = '#20142c';
    ctx.beginPath();
    ctx.arc(-offsetX + eyeR * 0.08, offsetY + eyeR * 0.16, eyeR * 0.52, 0, Math.PI * 2);
    ctx.arc(offsetX - eyeR * 0.08, offsetY + eyeR * 0.16, eyeR * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // Cute twin catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-offsetX - eyeR * 0.12, offsetY - eyeR * 0.1, eyeR * 0.2, 0, Math.PI * 2);
    ctx.arc(offsetX - eyeR * 0.24, offsetY - eyeR * 0.1, eyeR * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBody(ctx, cx, cy, radius, color, options) {
    var opts = options || {};
    var sx = opts.scaleX === undefined ? 1 : opts.scaleX;
    var sy = opts.scaleY === undefined ? 1 : opts.scaleY;
    var wobble = opts.wobble || 0;
    var popFlash = opts.popFlash || 0;
    var isPowerDouble = Boolean(opts.isPowerDouble);
    var cell = opts.cell || radius / 0.46;
    var scale = opts.scale === undefined ? 1 : opts.scale;
    var drawEyesFlag = opts.eyes !== false;

    var effSx = sx;
    var effSy = sy;
    var rot = 0;
    if (typeof wobble === 'number' && wobble !== 0) {
      var w = Math.max(-1, Math.min(1, wobble));
      effSx *= 1 + w * 0.08;
      effSy *= 1 - w * 0.08;
      rot = w * 0.07;
    }

    // Keep squashed bottoms planted gently on the floor
    var squashShiftY = effSy < 1 ? (1 - effSy) * cell * 0.3 : 0;
    var pal = paletteFor(color);

    ctx.save();
    ctx.translate(cx, cy + squashShiftY);
    if (rot !== 0) ctx.rotate(rot);
    if (effSx !== 1 || effSy !== 1) ctx.scale(effSx, effSy);

    // Popping white-gold swelling halo underneath
    if (popFlash > 0) {
      var haloR = cell * (0.56 + popFlash * 0.26) * scale;
      var haloGrad = ctx.createRadialGradient(0, 0, haloR * 0.15, 0, 0, haloR);
      haloGrad.addColorStop(0, 'rgba(255, 255, 245, ' + (0.9 * popFlash).toFixed(3) + ')');
      haloGrad.addColorStop(0.45, 'rgba(255, 224, 110, ' + (0.68 * popFlash).toFixed(3) + ')');
      haloGrad.addColorStop(1, 'rgba(255, 196, 31, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fever power-double golden sparkle outline
    if (isPowerDouble) {
      var doubleR = cell * 0.52 * scale;
      var dblGrad = ctx.createRadialGradient(0, 0, doubleR * 0.65, 0, 0, doubleR * 1.12);
      dblGrad.addColorStop(0, 'rgba(255, 224, 102, 0)');
      dblGrad.addColorStop(0.7, 'rgba(255, 215, 70, 0.42)');
      dblGrad.addColorStop(1, 'rgba(255, 244, 180, 0)');
      ctx.fillStyle = dblGrad;
      ctx.beginPath();
      ctx.arc(0, 0, doubleR * 1.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 232, 128, 0.88)';
      ctx.lineWidth = Math.max(1.5, cell * 0.055);
      ctx.beginPath();
      ctx.arc(0, 0, doubleR * 0.94, 0, Math.PI * 2);
      ctx.stroke();
    }

    var usedArt = false;
    var spriteImg = PUYO_SPRITES[color];
    var jpgImg = PUYO_IMAGES[color];

    if (isImageReady(spriteImg)) {
      // Transparent PNG sprite: draw WITHOUT circular clipping and slightly larger
      var spriteR = cell * 0.49 * scale;
      ctx.drawImage(spriteImg, -spriteR, -spriteR, spriteR * 2, spriteR * 2);
      usedArt = true;
    } else if (isImageReady(jpgImg)) {
      var jpgR = cell * 0.46 * scale;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, jpgR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(jpgImg, -jpgR, -jpgR, jpgR * 2, jpgR * 2);
      ctx.restore();

      // Subtle glossy rim overlay to unify JPG art with concave bridges
      ctx.strokeStyle = pal.light;
      ctx.lineWidth = Math.max(1, jpgR * 0.06);
      ctx.globalAlpha *= 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, jpgR - 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, ctx.globalAlpha / 0.35);
      usedArt = true;
    } else {
      var procR = cell * 0.46 * scale;
      drawProceduralJelly(ctx, procR, color);
      if (drawEyesFlag && color !== 'garbage') {
        drawEyesLocal(ctx, procR);
      }
      usedArt = false;
    }

    // Power-double corner twinkle sparks on top
    if (isPowerDouble) {
      var sparkR = cell * 0.44 * scale;
      ctx.fillStyle = '#fff9d6';
      drawStar(ctx, -sparkR * 0.72, -sparkR * 0.72, cell * 0.14 * scale, cell * 0.05 * scale, 4, 0.25);
      ctx.fill();
      drawStar(ctx, sparkR * 0.74, sparkR * 0.66, cell * 0.11 * scale, cell * 0.04 * scale, 4, 0.6);
      ctx.fill();
    }

    // Popping white-gold core flash + star burst
    if (popFlash > 0) {
      var flashR = cell * 0.48 * scale;
      ctx.save();
      ctx.globalAlpha *= Math.min(0.9, popFlash * 0.88);
      var flashGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, flashR);
      flashGrad.addColorStop(0, '#ffffff');
      flashGrad.addColorStop(0.55, 'rgba(255, 240, 170, 0.85)');
      flashGrad.addColorStop(1, 'rgba(255, 215, 70, 0)');
      ctx.fillStyle = flashGrad;
      ctx.beginPath();
      ctx.arc(0, 0, flashR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      drawStar(ctx, 0, 0, flashR * (0.55 + popFlash * 0.45), flashR * 0.16, 4, popFlash * 0.8);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return usedArt;
  }

  /**
   * sprites: { row, col, color, alpha?, scale?, scaleX?, scaleY?, wobble?,
   *            popFlash?, isPowerDouble?, connect?, eyes? }
   * Row/col are in board coordinates (row may be fractional while falling).
   * Pass 1 draws all concave jelly bridges underneath; Pass 2 draws all bodies on top.
   */
  function drawSprites(ctx, sprites, cell, hiddenRows) {
    if (!sprites || sprites.length === 0) return;
    var hRows = hiddenRows || 0;
    var connectable = {};

    for (var i = 0; i < sprites.length; i += 1) {
      var sp = sprites[i];
      if (sp.connect === false || sp.color === 'garbage') continue;
      if (sp.row !== Math.round(sp.row) || sp.col !== Math.round(sp.col)) continue;
      var sc = sp.scale === undefined ? 1 : sp.scale;
      var al = sp.alpha === undefined ? 1 : sp.alpha;
      if (al <= 0 || sc < 0.92) continue;
      connectable[sp.row + ',' + sp.col] = sp;
    }

    // Pass 1: Draw organic concave bridges once per same-color pair (right and down)
    for (var j = 0; j < sprites.length; j += 1) {
      var sprite = sprites[j];
      if (sprite.connect === false || sprite.color === 'garbage') continue;
      if (sprite.row !== Math.round(sprite.row) || sprite.col !== Math.round(sprite.col)) continue;
      var scale = sprite.scale === undefined ? 1 : sprite.scale;
      var alpha = sprite.alpha === undefined ? 1 : sprite.alpha;
      if (alpha <= 0 || scale < 0.92) continue;

      var cx = sprite.col * cell + cell * 0.5;
      var cy = (sprite.row - hRows) * cell + cell * 0.5;

      var right = connectable[sprite.row + ',' + (sprite.col + 1)];
      if (right && right.color === sprite.color) {
        var rAlpha = Math.min(alpha, right.alpha === undefined ? 1 : right.alpha);
        ctx.save();
        ctx.globalAlpha = rAlpha;
        drawConnection(ctx, cx, cy, cell, sprite.color, 0, 1);
        ctx.restore();
      }

      var down = connectable[(sprite.row + 1) + ',' + sprite.col];
      if (down && down.color === sprite.color) {
        var dAlpha = Math.min(alpha, down.alpha === undefined ? 1 : down.alpha);
        ctx.save();
        ctx.globalAlpha = dAlpha;
        drawConnection(ctx, cx, cy, cell, sprite.color, 1, 0);
        ctx.restore();
      }
    }

    // Pass 2: Draw all puyo bodies on top so bridges never overlap eyes
    for (var k = 0; k < sprites.length; k += 1) {
      var item = sprites[k];
      var sScale = item.scale === undefined ? 1 : item.scale;
      var sAlpha = item.alpha === undefined ? 1 : item.alpha;
      if (sAlpha <= 0 || sScale <= 0) continue;

      var bx = item.col * cell + cell * 0.5;
      var by = (item.row - hRows) * cell + cell * 0.5;

      ctx.save();
      ctx.globalAlpha = sAlpha;
      drawBody(ctx, bx, by, cell * 0.46 * sScale, item.color, {
        cell: cell,
        scale: sScale,
        scaleX: item.scaleX,
        scaleY: item.scaleY,
        wobble: item.wobble,
        popFlash: item.popFlash,
        isPowerDouble: item.isPowerDouble,
        eyes: item.eyes,
      });
      ctx.restore();
    }
  }

  function drawFieldBackground(ctx, cols, rows, cell) {
    var width = cols * cell;
    var height = rows * cell;
    ctx.clearRect(0, 0, width, height);

    if (activeTheme.useStageImage && isImageReady(STAGE_IMAGE)) {
      ctx.drawImage(STAGE_IMAGE, 0, 0, width, height);
      ctx.fillStyle = activeTheme.fieldTint;
      ctx.fillRect(0, 0, width, height);
    } else {
      var backdrop = ctx.createLinearGradient(0, 0, 0, height);
      backdrop.addColorStop(0, activeTheme.fieldTop);
      backdrop.addColorStop(1, activeTheme.fieldBottom);
      ctx.fillStyle = backdrop;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = activeTheme.fieldTint;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle arcade depth vignette
    var vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.25,
      width * 0.5,
      height * 0.5,
      height * 0.72
    );
    vig.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
    vig.addColorStop(1, 'rgba(4, 2, 16, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1;
    for (var c = 1; c < cols; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * cell + 0.5, 0);
      ctx.lineTo(c * cell + 0.5, height);
      ctx.stroke();
    }
    for (var r = 1; r < rows; r += 1) {
      ctx.beginPath();
      ctx.moveTo(0, r * cell + 0.5);
      ctx.lineTo(width, r * cell + 0.5);
      ctx.stroke();
    }
  }

  /** Shades the hidden buffer row and marks the death cell, so danger is visible early. */
  function drawFieldMarkers(ctx, cols, hiddenRows, spawnCol, cell) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fillRect(0, 0, cols * cell, hiddenRows * cell);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(0, hiddenRows * cell + 0.5);
    ctx.lineTo(cols * cell, hiddenRows * cell + 0.5);
    ctx.stroke();

    // Death / spawn cell warning border + classic subtle X mark
    var dx = spawnCol * cell;
    var dy = hiddenRows * cell;
    ctx.strokeStyle = 'rgba(255, 110, 150, 0.48)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(dx + 0.5, dy + 0.5, cell - 1, cell - 1);

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 100, 140, 0.45)';
    ctx.lineWidth = Math.max(1.8, cell * 0.075);
    ctx.lineCap = 'round';
    var m = cell * 0.28;
    ctx.beginPath();
    ctx.moveTo(dx + m, dy + m);
    ctx.lineTo(dx + cell - m, dy + cell - m);
    ctx.moveTo(dx + cell - m, dy + m);
    ctx.lineTo(dx + m, dy + cell - m);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Enhanced ghost preview: when item.color is supplied, renders a soft vertical guide beam,
   * translucent color-tinted jelly silhouette (alpha 0.28), and crisp colored dashed ring.
   */
  function drawGhost(ctx, cells, cell, hiddenRows) {
    if (!cells || cells.length === 0) return;
    var hRows = hiddenRows || 0;
    ctx.save();

    // Draw faint vertical guide beams first so circles layer cleanly on top
    var beamCols = {};
    cells.forEach(function (item) {
      if (!item.color) return;
      var cx = item.col * cell + cell * 0.5;
      var cy = (item.row - hRows) * cell + cell * 0.5;
      var prev = beamCols[item.col];
      if (!prev || cy > prev.cy) {
        beamCols[item.col] = { cx: cx, cy: cy, color: item.color };
      }
    });

    Object.keys(beamCols).forEach(function (colKey) {
      var b = beamCols[colKey];
      var pal = paletteFor(b.color);
      var beamW = cell * 0.44;
      var topY = 0;
      var botY = Math.max(0, b.cy);
      if (botY <= topY) return;
      var beamGrad = ctx.createLinearGradient(0, topY, 0, botY);
      beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      beamGrad.addColorStop(0.65, pal.base);
      beamGrad.addColorStop(1, pal.light);
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = beamGrad;
      ctx.fillRect(b.cx - beamW * 0.5, topY, beamW, botY - topY);
      ctx.restore();
    });

    cells.forEach(function (item) {
      var cx = item.col * cell + cell * 0.5;
      var cy = (item.row - hRows) * cell + cell * 0.5;
      var r = cell * 0.41;

      if (item.color) {
        var pal = paletteFor(item.color);

        // Soft translucent color-tinted jelly silhouette
        ctx.save();
        ctx.globalAlpha = 0.28;
        var silGrad = ctx.createRadialGradient(
          cx - r * 0.3,
          cy - r * 0.35,
          r * 0.1,
          cx,
          cy,
          r
        );
        silGrad.addColorStop(0, pal.light);
        silGrad.addColorStop(0.6, pal.base);
        silGrad.addColorStop(1, pal.dark);
        ctx.fillStyle = silGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        // Tiny translucent specular dot
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.24;
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.3, cy - r * 0.38, r * 0.22, r * 0.13, -0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Crisp colored dashed ring
        ctx.save();
        ctx.strokeStyle = pal.light;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.85;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    ctx.restore();
  }

  /** Hint landing cells: warm gold ring + soft fill so the suggestion stays readable. */
  function drawHint(ctx, cells, cell, hiddenRows) {
    if (!cells || cells.length === 0) return;
    var hRows = hiddenRows || 0;
    ctx.save();
    cells.forEach(function (item) {
      var y = (item.row - hRows) * cell;
      var cx = item.col * cell + cell / 2;
      var cy = y + cell / 2;
      var radius = cell * 0.42;
      ctx.fillStyle = 'rgba(255, 196, 31, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 210, 80, 0.95)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (item.color) {
        ctx.save();
        ctx.globalAlpha = 0.38;
        drawBody(ctx, cx, cy, cell * 0.38, item.color, { cell: cell, scale: 0.84 });
        ctx.restore();
      }
    });
    ctx.restore();
  }

  /** Small standalone pair used by the Next preview; child on top, axis below. */
  function drawPreviewPair(ctx, x, y, cell, pair) {
    if (!pair) return;
    var pad = cell * 0.1;
    var isDouble = pair.axis && pair.axis === pair.child;
    ctx.save();
    ctx.fillStyle = isDouble ? 'rgba(255, 215, 80, 0.12)' : 'rgba(255, 255, 255, 0.05)';
    roundRect(ctx, x - pad, y - pad, cell + pad * 2, cell * 2 + pad * 2, cell * 0.3);
    ctx.fill();
    if (isDouble) {
      ctx.strokeStyle = 'rgba(255, 215, 80, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.translate(x, y);
    drawSprites(
      ctx,
      [
        { row: 0, col: 0, color: pair.child, connect: false, isPowerDouble: Boolean(pair.isPowerDouble) },
        { row: 1, col: 0, color: pair.axis, connect: false, isPowerDouble: Boolean(pair.isPowerDouble) },
      ],
      cell,
      0
    );
    ctx.restore();
  }

  /**
   * Luminous golden-magenta arcane border pulse, corner star runes,
   * and rising magical motes during Fever Mode.
   */
  function drawFeverOverlay(ctx, cols, rows, cell, timeSec, feverRemainingSec) {
    var width = cols * cell;
    var height = rows * cell;
    var t = typeof timeSec === 'number' ? timeSec : 0;
    var urgent = typeof feverRemainingSec === 'number' && feverRemainingSec > 0 && feverRemainingSec <= 4;
    var pulseSpeed = urgent ? 9.5 : 4.2;
    var pulse = 0.5 + 0.5 * Math.sin(t * pulseSpeed);

    ctx.save();

    // Subtle top & bottom golden-magenta radiance wash (keeps field colors clear)
    var topWash = ctx.createLinearGradient(0, 0, 0, cell * 2.4);
    topWash.addColorStop(0, urgent ? 'rgba(255, 72, 130, 0.28)' : 'rgba(255, 200, 56, 0.24)');
    topWash.addColorStop(1, 'rgba(255, 80, 190, 0)');
    ctx.fillStyle = topWash;
    ctx.fillRect(0, 0, width, cell * 2.4);

    var botWash = ctx.createLinearGradient(0, height - cell * 2.2, 0, height);
    botWash.addColorStop(0, 'rgba(232, 74, 210, 0)');
    botWash.addColorStop(1, 'rgba(232, 74, 210, ' + (0.16 + pulse * 0.1).toFixed(3) + ')');
    ctx.fillStyle = botWash;
    ctx.fillRect(0, height - cell * 2.2, width, cell * 2.2);

    // Rising glowing arcane particles across the field
    var moteCount = 12;
    for (var i = 0; i < moteCount; i += 1) {
      var seed = (i * 1.6180339) % 1;
      var mx = ((seed * 0.88 + 0.06) + Math.sin(t * 1.4 + i * 2.1) * 0.03) * width;
      var my = (1 - ((t * (0.18 + (i % 3) * 0.07) + i * 0.13) % 1)) * height;
      var mr = cell * (0.045 + (i % 3) * 0.022);
      var mAlpha = 0.35 + 0.45 * Math.sin(t * 3.5 + i);
      ctx.fillStyle = i % 2 === 0
        ? 'rgba(255, 232, 120, ' + mAlpha.toFixed(3) + ')'
        : 'rgba(255, 118, 224, ' + mAlpha.toFixed(3) + ')';
      drawStar(ctx, mx, my, mr * 2.1, mr * 0.7, 4, t * 1.2 + i);
      ctx.fill();
    }

    // Luminous golden-magenta arcane border pulse
    var borderGrad = ctx.createLinearGradient(0, 0, width, height);
    borderGrad.addColorStop(0, '#ffe169');
    borderGrad.addColorStop(0.5, '#ff4fc3');
    borderGrad.addColorStop(1, '#ffc41f');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = Math.max(3, cell * (0.11 + pulse * 0.05));
    ctx.globalAlpha = 0.65 + pulse * 0.35;
    ctx.shadowColor = urgent ? '#ff3b7c' : '#ffd24c';
    ctx.shadowBlur = 12 + pulse * 10;
    roundRect(ctx, 2, 2, width - 4, height - 4, 8);
    ctx.stroke();

    // Corner star runes
    ctx.shadowBlur = 8;
    var corners = [
      [cell * 0.45, cell * 0.45],
      [width - cell * 0.45, cell * 0.45],
      [cell * 0.45, height - cell * 0.45],
      [width - cell * 0.45, height - cell * 0.45],
    ];
    for (var c = 0; c < corners.length; c += 1) {
      var rx = corners[c][0];
      var ry = corners[c][1];
      ctx.strokeStyle = 'rgba(255, 228, 120, ' + (0.45 + pulse * 0.35).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rx, ry, cell * 0.26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fff3b0';
      drawStar(ctx, rx, ry, cell * (0.18 + pulse * 0.05), cell * 0.06, 4, t * 1.6 + c * 0.8);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Pulsing golden star target ring + bouncing glowing diamond/arrow above the Fever
   * ignition cell so players instantly spot where to drop to unleash a 3-8 chain.
   */
  function drawTriggerBeacon(ctx, col, row, color, cell, hiddenRows, timeSec) {
    if (col === undefined || col === null || row === undefined || row === null) return;
    var hRows = hiddenRows || 0;
    var t = typeof timeSec === 'number' ? timeSec : 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 7.2);
    var cx = col * cell + cell * 0.5;
    var cy = (row - hRows) * cell + cell * 0.5;
    var pal = paletteFor(color);

    ctx.save();

    // Soft color-matched target glow inside the ignition cell
    var glowR = cell * (0.52 + pulse * 0.14);
    var glow = ctx.createRadialGradient(cx, cy, cell * 0.08, cx, cy, glowR);
    glow.addColorStop(0, 'rgba(255, 248, 190, 0.72)');
    glow.addColorStop(0.5, pal.glow || 'rgba(255, 200, 36, 0.5)');
    glow.addColorStop(1, 'rgba(255, 200, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing outer golden ring
    ctx.strokeStyle = '#ffe566';
    ctx.lineWidth = Math.max(2.2, cell * 0.08);
    ctx.shadowColor = '#ffc41f';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.42 + pulse * 0.08), 0, Math.PI * 2);
    ctx.stroke();

    // Inner color-coded dashed aiming ring
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.light;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.31, t * 2.2, t * 2.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Orbiting twin golden star sparks
    for (var s = 0; s < 2; s += 1) {
      var ang = t * 3.0 + s * Math.PI;
      var sx = cx + Math.cos(ang) * cell * 0.48;
      var sy = cy + Math.sin(ang) * cell * 0.48;
      ctx.fillStyle = '#fff9d1';
      drawStar(ctx, sx, sy, cell * 0.14, cell * 0.05, 4, -t * 2);
      ctx.fill();
    }

    // Bouncing glowing downward arrow + diamond beacon above the cell
    var bounce = Math.sin(t * 7.2) * cell * 0.13;
    var arrowBaseY = Math.max(cell * 0.55, cy - cell * 0.82 + bounce);
    var arrowW = cell * 0.28;
    var arrowH = cell * 0.28;

    ctx.shadowColor = '#ffbe0b';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffe875';
    ctx.strokeStyle = '#6b2f00';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, arrowBaseY + arrowH);
    ctx.lineTo(cx - arrowW, arrowBaseY - arrowH * 0.1);
    ctx.lineTo(cx - arrowW * 0.4, arrowBaseY - arrowH * 0.1);
    ctx.lineTo(cx, arrowBaseY - arrowH * 0.85);
    ctx.lineTo(cx + arrowW * 0.4, arrowBaseY - arrowH * 0.1);
    ctx.lineTo(cx + arrowW, arrowBaseY - arrowH * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner diamond core in target color
    ctx.shadowBlur = 0;
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.arc(cx, arrowBaseY, cell * 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Iridescent gold shimmer inner frame while the player holds a stored All Clear (+30) charge.
   */
  function drawAllClearAura(ctx, cols, rows, cell, timeSec) {
    var width = cols * cell;
    var height = rows * cell;
    var t = typeof timeSec === 'number' ? timeSec : 0;
    var shimmer = 0.5 + 0.5 * Math.sin(t * 3.8);

    ctx.save();

    // Iridescent gold-cyan-rose shifting inner frame gradient
    var shift = (t * 0.45) % 1;
    var frameGrad = ctx.createLinearGradient(
      width * (shift - 0.3),
      0,
      width * (shift + 0.7),
      height
    );
    frameGrad.addColorStop(0, '#fff3a8');
    frameGrad.addColorStop(0.28, '#ffc41f');
    frameGrad.addColorStop(0.55, '#8cf7ff');
    frameGrad.addColorStop(0.8, '#ffb8f0');
    frameGrad.addColorStop(1, '#ffe570');

    ctx.strokeStyle = frameGrad;
    ctx.lineWidth = Math.max(2.5, cell * 0.09);
    ctx.globalAlpha = 0.6 + shimmer * 0.32;
    ctx.shadowColor = '#ffd740';
    ctx.shadowBlur = 10 + shimmer * 6;
    roundRect(ctx, 4, 4, width - 8, height - 8, 7);
    ctx.stroke();

    // Subtle shimmering golden header band
    var topAura = ctx.createLinearGradient(0, 0, 0, cell * 1.4);
    topAura.addColorStop(0, 'rgba(255, 224, 96, ' + (0.16 + shimmer * 0.08).toFixed(3) + ')');
    topAura.addColorStop(1, 'rgba(255, 224, 96, 0)');
    ctx.shadowBlur = 0;
    ctx.fillStyle = topAura;
    ctx.fillRect(4, 4, width - 8, cell * 1.4);

    // Twinkling iridescent perimeter stars
    var perim = (width + height) * 2;
    for (var i = 0; i < 4; i += 1) {
      var dist = ((t * 95 + (i * perim) / 4) % perim);
      var sx = 5;
      var sy = 5;
      if (dist < width) {
        sx = dist;
        sy = 5;
      } else if (dist < width + height) {
        sx = width - 5;
        sy = dist - width;
      } else if (dist < width * 2 + height) {
        sx = width - (dist - width - height);
        sy = height - 5;
      } else {
        sx = 5;
        sy = height - (dist - width * 2 - height);
      }
      ctx.fillStyle = '#fffbe0';
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 6 + i);
      drawStar(ctx, sx, sy, cell * 0.16, cell * 0.05, 4, t * 2 + i);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Renders transient canvas VFX particles passed from main.js:
   * - 'pop': glossy jelly droplets + star sparks flying outward
   * - 'ring': expanding chain shockwave ring
   * - 'garbageFall': falling silver-slate nuisance meteors with impact dust ring
   * - 'purify': emerald alchemy sweep beam
   */
  function drawVfx(ctx, fxList, cell, hiddenRows) {
    if (!Array.isArray(fxList) || fxList.length === 0) return;
    var hRows = hiddenRows || 0;
    var canvasW = ctx.canvas ? ctx.canvas.width : cell * 6;
    var canvasH = ctx.canvas ? ctx.canvas.height : cell * 13;

    ctx.save();
    for (var i = 0; i < fxList.length; i += 1) {
      var fx = fxList[i];
      if (!fx || !fx.type) continue;

      if (fx.type === 'pop') {
        var maxLife = fx.maxLife > 0 ? fx.maxLife : 1;
        var ratio = Math.max(0, Math.min(1, fx.life / maxLife));
        if (ratio <= 0) continue;
        var pal = paletteFor(fx.color);
        var pr = (fx.r || cell * 0.16) * (0.45 + 0.55 * ratio);

        ctx.save();
        ctx.globalAlpha = ratio;
        // Glossy jelly droplet
        var dg = ctx.createRadialGradient(fx.x - pr * 0.3, fx.y - pr * 0.3, pr * 0.1, fx.x, fx.y, pr);
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.35, pal.light);
        dg.addColorStop(1, pal.base);
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, pr, 0, Math.PI * 2);
        ctx.fill();

        // Crisp twinkling star spark
        if (ratio > 0.35) {
          ctx.fillStyle = '#fff9d6';
          drawStar(ctx, fx.x, fx.y, pr * 1.45, pr * 0.38, 4, (1 - ratio) * 4);
          ctx.fill();
        }
        ctx.restore();
      } else if (fx.type === 'ring') {
        var rMax = fx.maxLife > 0 ? fx.maxLife : 1;
        var rRatio = Math.max(0, Math.min(1, fx.life / rMax));
        if (rRatio <= 0) continue;
        var rPal = paletteFor(fx.color);
        var curR = typeof fx.radius === 'number'
          ? fx.radius
          : (fx.maxRadius || cell * 2) * (1 - rRatio);

        ctx.save();
        ctx.globalAlpha = rRatio * 0.9;
        ctx.strokeStyle = rPal.light;
        ctx.lineWidth = Math.max(1.5, cell * 0.14 * rRatio);
        ctx.shadowColor = rPal.base;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, Math.max(1, curR), 0, Math.PI * 2);
        ctx.stroke();

        // Inner crisp gold-white shock ring
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 250, 220, ' + (rRatio * 0.85).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, cell * 0.05 * rRatio);
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, Math.max(1, curR * 0.86), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (fx.type === 'garbageFall') {
        var p = Math.max(0, Math.min(1, fx.progress === undefined ? 0 : fx.progress));
        var fromR = fx.fromRow === undefined ? -1 : fx.fromRow;
        var toR = fx.toRow === undefined ? 0 : fx.toRow;
        var curRow = fromR + (toR - fromR) * p;
        var gx = fx.col * cell + cell * 0.5;
        var gy = (curRow - hRows) * cell + cell * 0.5;
        var gr = cell * 0.36;

        ctx.save();
        // Meteor vertical streak trail
        var trailLen = cell * (1.2 + Math.min(3, (fx.count || 1) * 0.35));
        var trailGrad = ctx.createLinearGradient(gx, gy - trailLen, gx, gy);
        trailGrad.addColorStop(0, 'rgba(180, 198, 224, 0)');
        trailGrad.addColorStop(1, 'rgba(226, 236, 250, 0.55)');
        ctx.fillStyle = trailGrad;
        ctx.beginPath();
        ctx.moveTo(gx - gr * 0.72, gy);
        ctx.lineTo(gx, gy - trailLen);
        ctx.lineTo(gx + gr * 0.72, gy);
        ctx.closePath();
        ctx.fill();

        // Silver-slate nuisance meteor orb
        var mGrad = ctx.createRadialGradient(gx - gr * 0.3, gy - gr * 0.35, gr * 0.1, gx, gy, gr);
        mGrad.addColorStop(0, '#ffffff');
        mGrad.addColorStop(0.45, '#d5dfec');
        mGrad.addColorStop(1, '#5d687a');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Impact dust ring near touchdown
        if (p >= 0.72) {
          var imp = (p - 0.72) / 0.28;
          var impY = (toR - hRows) * cell + cell * 0.78;
          ctx.globalAlpha = (1 - imp) * 0.85;
          ctx.strokeStyle = '#e2eaf5';
          ctx.lineWidth = Math.max(1.2, cell * 0.08 * (1 - imp));
          ctx.beginPath();
          ctx.ellipse(
            gx,
            impY,
            cell * (0.35 + imp * 0.55),
            cell * (0.12 + imp * 0.16),
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.type === 'purify') {
        var pMax = fx.maxLife > 0 ? fx.maxLife : 1;
        var pRatio = Math.max(0, Math.min(1, fx.life / pMax));
        if (pRatio <= 0) continue;
        var beamY = typeof fx.y === 'number' ? fx.y : (1 - pRatio) * canvasH;
        var bandH = cell * 1.9;

        ctx.save();
        ctx.globalAlpha = Math.min(1, pRatio * 1.15);
        var sweepGrad = ctx.createLinearGradient(0, beamY - bandH * 0.5, 0, beamY + bandH * 0.5);
        sweepGrad.addColorStop(0, 'rgba(57, 217, 156, 0)');
        sweepGrad.addColorStop(0.42, 'rgba(57, 217, 156, 0.42)');
        sweepGrad.addColorStop(0.5, 'rgba(220, 255, 240, 0.92)');
        sweepGrad.addColorStop(0.58, 'rgba(57, 217, 156, 0.42)');
        sweepGrad.addColorStop(1, 'rgba(57, 217, 156, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(0, beamY - bandH * 0.5, canvasW, bandH);

        // Bright alchemy core line
        ctx.strokeStyle = '#d9fff0';
        ctx.lineWidth = Math.max(2.5, cell * 0.1);
        ctx.shadowColor = '#39d99c';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, beamY);
        ctx.lineTo(canvasW, beamY);
        ctx.stroke();

        // Sparkling emerald alchemy motes along the beam
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#eafff5';
        for (var m = 0; m < 6; m += 1) {
          var sx = ((m + 0.5) / 6) * canvasW;
          var sy = beamY + Math.sin(m * 1.9 + pRatio * 9) * cell * 0.35;
          drawStar(ctx, sx, sy, cell * 0.18 * pRatio, cell * 0.055 * pRatio, 4, pRatio * 3 + m);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  global.PuyoRender = {
    PALETTE: PALETTE,
    setBoardTheme: setBoardTheme,
    drawFieldBackground: drawFieldBackground,
    drawFieldMarkers: drawFieldMarkers,
    drawGhost: drawGhost,
    drawHint: drawHint,
    drawSprites: drawSprites,
    drawPreviewPair: drawPreviewPair,
    roundRect: roundRect,
    drawFeverOverlay: drawFeverOverlay,
    drawTriggerBeacon: drawTriggerBeacon,
    drawAllClearAura: drawAllClearAura,
    drawVfx: drawVfx,
  };
})(window);
