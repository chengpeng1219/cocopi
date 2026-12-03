const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const EXPORT_PADDING = 18;
const MAX_CANVAS_SIDE = 16_384;

const STYLE_PROPERTIES = [
  'color',
  'display',
  'dominant-baseline',
  'fill',
  'fill-opacity',
  'fill-rule',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'opacity',
  'paint-order',
  'shape-rendering',
  'stroke',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-width',
  'text-anchor',
  'visibility',
];

function getBlockBounds(workspace) {
  const root = workspace.getParentSvg();
  const rootRect = root.getBoundingClientRect();
  const blocks = workspace.getTopBlocks(false);
  if (blocks.length === 0) {
    throw new Error('当前没有可截图的积木');
  }

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const block of blocks) {
    const svgRoot = block.getSvgRoot();
    if (!svgRoot) continue;
    const rect = svgRoot.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    left = Math.min(left, rect.left - rootRect.left);
    top = Math.min(top, rect.top - rootRect.top);
    right = Math.max(right, rect.right - rootRect.left);
    bottom = Math.max(bottom, rect.bottom - rootRect.top);
  }

  if (!Number.isFinite(left) || right <= left || bottom <= top) {
    throw new Error('无法计算积木截图范围');
  }

  const x = Math.floor(left - EXPORT_PADDING);
  const y = Math.floor(top - EXPORT_PADDING);
  return {
    x,
    y,
    width: Math.ceil(right - left + EXPORT_PADDING * 2),
    height: Math.ceil(bottom - top + EXPORT_PADDING * 2),
  };
}

function copyComputedSvgStyles(source, clone) {
  const computed = getComputedStyle(source);
  for (const property of STYLE_PROPERTIES) {
    const value = computed.getPropertyValue(property);
    if (value) clone.style.setProperty(property, value);
  }
  const sourceChildren = [...source.children];
  const cloneChildren = [...clone.children];
  for (let index = 0; index < sourceChildren.length; index += 1) {
    copyComputedSvgStyles(sourceChildren[index], cloneChildren[index]);
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function inlineSvgImages(sourceSvg, cloneSvg) {
  const sourceImages = [...sourceSvg.querySelectorAll('image')];
  const cloneImages = [...cloneSvg.querySelectorAll('image')];
  const dataUrlCache = new Map();

  await Promise.all(
    sourceImages.map(async (sourceImage, index) => {
      const cloneImage = cloneImages[index];
      if (!cloneImage) return;
      const href =
        sourceImage.getAttributeNS(XLINK_NS, 'href') ||
        sourceImage.getAttribute('href');
      if (!href || href.startsWith('data:')) return;

      try {
        if (!dataUrlCache.has(href)) {
          dataUrlCache.set(
            href,
            fetch(new URL(href, document.baseURI))
              .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.blob();
              })
              .then(blobToDataUrl)
          );
        }
        const dataUrl = await dataUrlCache.get(href);
        cloneImage.setAttribute('href', dataUrl);
        cloneImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);
      } catch (_) {
        cloneImage.remove();
      }
    })
  );
}

async function createBlockSvg(workspace) {
  const sourceSvg = workspace.getParentSvg();
  const sourceCanvas = sourceSvg.querySelector('.blocklyBlockCanvas');
  if (!sourceCanvas) {
    throw new Error('积木画布尚未就绪');
  }
  const bounds = getBlockBounds(workspace);
  const cloneSvg = document.createElementNS(SVG_NS, 'svg');
  cloneSvg.setAttribute('xmlns', SVG_NS);
  cloneSvg.setAttribute('xmlns:xlink', XLINK_NS);
  cloneSvg.setAttribute('width', String(bounds.width));
  cloneSvg.setAttribute('height', String(bounds.height));
  cloneSvg.setAttribute(
    'viewBox',
    `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`
  );
  cloneSvg.style.background = 'transparent';

  const sourceDefs = sourceSvg.querySelector('defs');
  if (sourceDefs) cloneSvg.appendChild(sourceDefs.cloneNode(true));
  const cloneCanvas = sourceCanvas.cloneNode(true);
  copyComputedSvgStyles(sourceCanvas, cloneCanvas);
  cloneSvg.appendChild(cloneCanvas);
  await inlineSvgImages(sourceCanvas, cloneCanvas);
  return { svg: cloneSvg, bounds };
}

function svgToImage(svg) {
  const serialized = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([serialized], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('积木 SVG 渲染失败'));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('积木截图编码失败'));
    }, 'image/png');
  });
}

export async function captureBlocklyPng(workspace) {
  if (!workspace) throw new Error('积木工作区尚未就绪');
  workspace.hideChaff();
  const { svg, bounds } = await createBlockSvg(workspace);
  const { image, url } = await svgToImage(svg);
  try {
    const requestedScale = 2;
    const scale = Math.min(
      requestedScale,
      MAX_CANVAS_SIDE / bounds.width,
      MAX_CANVAS_SIDE / bounds.height
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(bounds.width * scale));
    canvas.height = Math.max(1, Math.floor(bounds.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器无法创建截图画布');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
