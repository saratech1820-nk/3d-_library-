import * as THREE from './vendor/three.module.min.js';

const width = 1.96;
const height = 3.06;
const board = .043;

function breakLines(context, text, maxWidth) {
  let line = '';
  const result = [];
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (context.measureText(next).width > maxWidth && line) {
      result.push(line);
      line = word;
    } else line = next;
  }
  if (line) result.push(line);
  return result;
}

function drawMotif(context, motif, w, h, variant, accent) {
  context.save();
  context.translate(w / 2, h * .69);
  context.strokeStyle = accent || context.fillStyle;
  context.lineWidth = 1.6;
  const rot = (variant % 7) * .28;

  if (motif === 'lattice' || motif === 'grid' || motif === 'matrix') {
    for (let i = -3; i <= 3; i++) {
      context.strokeRect(-110 + i * 10, -110 + i * 10, 220 - Math.abs(i) * 20, 220 - Math.abs(i) * 20);
    }
  } else if (motif === 'astrolabe' || motif === 'orbit' || motif === 'compass') {
    for (let i = 1; i <= 4; i++) {
      context.beginPath();
      context.arc(0, 0, i * 32, 0, Math.PI * 2);
      context.stroke();
    }
    for (let i = 0; i < 6; i++) {
      context.beginPath();
      context.ellipse(0, 0, 145, 44, rot + i * Math.PI / 6, 0, Math.PI * 2);
      context.stroke();
    }
  } else if (motif === 'prism' || motif === 'simplex' || motif === 'layers') {
    for (let i = 0; i < 8; i++) {
      context.save();
      context.rotate(rot + i * Math.PI / 8);
      context.strokeRect(-86, -86, 172, 172);
      context.restore();
    }
  } else if (motif === 'wave' || motif === 'waveform' || motif === 'thermal') {
    for (let row = -5; row <= 5; row++) {
      context.beginPath();
      for (let x = -140; x <= 140; x += 10) {
        const y = row * 16 + Math.sin(x * .045 + row * .6 + rot) * 14;
        if (x === -140) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
  } else {
    for (let index = 0; index < 14; index++) {
      context.beginPath();
      context.ellipse(0, 0, 148, 48 + 3 * (variant % 6), index * Math.PI / 14 + rot, 0, Math.PI * 2);
      context.stroke();
    }
  }
  context.beginPath();
  context.arc(0, 0, 11, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function texture(book, palette, face) {
  const canvas = document.createElement('canvas');
  const spine = face === 'spine';
  const paper = face === 'paper';
  canvas.width = spine ? 144 : 512;
  canvas.height = 768;
  const context = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  context.fillStyle = paper ? '#eee7d5' : palette.cover;
  context.fillRect(0, 0, w, h);
  if (!paper) {
    context.fillStyle = '#fff1';
    for (let x = 0; x < w; x += 3) context.fillRect(x, 0, 1, h);
    context.fillStyle = '#17141116';
    for (let y = 0; y < h; y += 4) context.fillRect(0, y, w, 1);
    const gradient = context.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#231b2860');
    gradient.addColorStop(.07, '#18152212');
    gradient.addColorStop(.45, '#fff0');
    gradient.addColorStop(1, '#16231a43');
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
  }

  context.fillStyle = paper ? '#30271e' : palette.ink;
  context.strokeStyle = context.fillStyle;
  if (spine) {
    if (palette.spineBand) {
      context.fillStyle = palette.spineBand;
      context.fillRect(10, 32, w - 20, 46);
      context.fillRect(10, h - 78, w - 20, 46);
    }
    context.fillStyle = palette.ink;
    context.lineWidth = 1.6;
    context.strokeRect(14, 28, w - 28, h - 56);
    context.save();
    context.translate(w / 2, h - 86);
    context.rotate(-Math.PI / 2);
    context.font = '600 32px Georgia';
    context.fillText(book.title, 0, -4, h - 180);
    context.font = '18px Georgia';
    context.fillText(book.authorNames || '', 0, 26, h - 180);
    context.restore();
  } else {
    context.font = '600 14px "Courier New"';
    context.fillText(paper ? 'TITLE PAGE' : ('LIBRARYPRO · ' + (book.categoryCode || 'IIST')), 36, 56);
    context.lineWidth = 1.5;
    context.strokeRect(36, 72, w - 72, 1);
    const size = book.title.length > 36 ? 42 : 52;
    context.font = size + 'px Georgia';
    breakLines(context, book.title, w - 72).slice(0, 5).forEach((line, index) => {
      context.fillText(line, 36, 132 + index * size * .98, w - 72);
    });
    if (face === 'front') {
      drawMotif(context, palette.motif || 'concentric', w, h, palette.variant || 0, palette.accent || palette.ink);
    }
    context.font = 'italic 24px Georgia';
    context.fillText(book.authorNames || '', 36, h - 52, w - 72);
  }
  const output = new THREE.CanvasTexture(canvas);
  output.colorSpace = THREE.SRGBColorSpace;
  output.anisotropy = 4;
  return output;
}

const material = (properties) => new THREE.MeshStandardMaterial({ roughness: .86, ...properties });
function mesh(geometry, surface, position, parent) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(...position);
  parent.add(object);
  return object;
}

function makeBook(book, palette, sharedEdgesTexture) {
  const group = new THREE.Group();
  const depth = THREE.MathUtils.clamp(.32 + (Number(book.pageCount || book.totalPages) || 240) / 1400, .36, .56);
  const face = (name) => material({ map: texture(book, palette, name) });
  const binding = material({ color: palette.cover });
  const paper = material({ color: '#eee5d1', side: THREE.DoubleSide });
  const block = material({ map: sharedEdgesTexture });
  mesh(new THREE.BoxGeometry(width - .12, height - .10, depth - .071),
    [block, block, block, block, face('paper'), paper], [.027, 0, -.017], group);
  const spine = mesh(new THREE.PlaneGeometry(depth + board, height), face('spine'), [-width / 2 - .003, 0, 0], group);
  spine.rotation.y = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(width, height, board),
    [binding, binding, binding, binding, binding, face('back')], [0, 0, -depth / 2], group);

  const pivot = new THREE.Group();
  pivot.name = 'front hinge';
  pivot.position.set(-width / 2, 0, depth / 2);
  group.add(pivot);
  mesh(new THREE.BoxGeometry(width, height, board),
    [binding, binding, binding, binding, face('front'), paper], [width / 2, 0, 0], pivot);
  const sheet = new THREE.PlaneGeometry(width - .12, height - .1, 24, 2);
  sheet.translate((width - .12) / 2, 0, 0);
  const page = mesh(sheet, paper, [-width / 2 + .055, 0, depth / 2 - .029], group);
  page.name = 'turning sheet';
  return { group, pivot, page, vertices: Float32Array.from(sheet.attributes.position.array) };
}

function pageCurl({ page, vertices }, progress) {
  page.visible = progress > .001 && progress < .998;
  if (!page.visible) return;
  const positions = page.geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const index = i * 3;
    const x = vertices[index];
    const bend = Math.PI * progress - .75 * Math.sin(Math.PI * progress) * x / (width - .12);
    positions.setXYZ(i, x * Math.cos(bend), vertices[index + 1], x * Math.sin(bend));
  }
  positions.needsUpdate = true;
  page.geometry.computeVertexNormals();
}

export function createBookScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 2.36, -2.36, .1, 60);
  camera.position.set(0, 0, 16);
  const light = new THREE.DirectionalLight('#fff6e6', 2.07);
  light.position.set(-4, 7, 9);
  scene.add(new THREE.HemisphereLight('#f3eddc', '#726a66', 1.19), light);
  const bounce = new THREE.DirectionalLight('#b8c8f1', .38);
  bounce.position.set(4, -2, 5);
  scene.add(bounce);

  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const ink = grain.getContext('2d');
  ink.fillStyle = '#eee5cf';
  ink.fillRect(0, 0, 128, 128);
  ink.fillStyle = '#8e7a5756';
  for (let index = 0; index < 128; index += 3) ink.fillRect(0, index, 128, 1);
  const sharedEdges = new THREE.CanvasTexture(grain);
  sharedEdges.colorSpace = THREE.SRGBColorSpace;

  let models = [];
  let mountedWidth = 0;
  let mountedHeight = 0;
  const worldHeight = 4.72;

  return {
    setBooks(books, paletteFor) {
      models.forEach((m) => scene.remove(m.group));
      models = books.map((book, index) => {
        const model = makeBook(book, paletteFor(index), sharedEdges);
        scene.add(model.group);
        return model;
      });
      if (books.length > 1 && books.length < 16) {
        const duplicates = models.map(({ group, vertices }) => {
          const instance = group.clone(true);
          const page = instance.getObjectByName('turning sheet');
          page.geometry = page.geometry.clone();
          scene.add(instance);
          return { group: instance, pivot: instance.getObjectByName('front hinge'), page, vertices };
        });
        models.push(...duplicates);
      }
    },
    draw(poses, sceneWidth, sceneHeight) {
      if (sceneWidth !== mountedWidth || sceneHeight !== mountedHeight) {
        mountedWidth = sceneWidth;
        mountedHeight = sceneHeight;
        const halfWidth = worldHeight * sceneWidth / Math.max(1, sceneHeight) / 2;
        camera.left = -halfWidth;
        camera.right = halfWidth;
        camera.updateProjectionMatrix();
        renderer.setSize(Math.max(1, sceneWidth), Math.max(1, sceneHeight), false);
      }
      models.forEach((model, index) => {
        const p = poses[index];
        model.group.visible = !!p;
        if (!p) return;
        model.group.position.set(p.x, p.y, p.z);
        model.group.rotation.set(p.pitch, p.yaw, p.roll);
        model.group.scale.set(p.scale, p.scale, p.scale * p.depth);
        model.pivot.rotation.y = -2.96 * p.open;
        pageCurl(model, p.page);
      });
      renderer.render(scene, camera);
    },
  };
}
