// Backdrop Figma plugin: receives PNG or MP4 bytes from the UI and places them
// as an image or video fill on the selected layers, or on a new frame.
figma.showUI(__html__, { width: 1040, height: 720, themeColors: false });

const FILLABLE = new Set(['RECTANGLE', 'FRAME', 'ELLIPSE', 'POLYGON', 'STAR', 'VECTOR', 'COMPONENT', 'INSTANCE', 'SECTION']);

function fillableSelection() {
  return figma.currentPage.selection.filter(n => FILLABLE.has(n.type) && 'fills' in n);
}

function postSelection() {
  const sel = fillableSelection();
  const first = sel[0];
  figma.ui.postMessage({
    type: 'selection',
    count: sel.length,
    width: first ? first.width : 0,
    height: first ? first.height : 0,
  });
}
figma.on('selectionchange', postSelection);
postSelection();

figma.ui.onmessage = async (msg) => {
  try {
    if (msg.type !== 'image' && msg.type !== 'video') return;
    let paint;
    if (msg.type === 'image') {
      const image = figma.createImage(msg.bytes);
      paint = { type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' };
    } else {
      const video = await figma.createVideoAsync(msg.bytes);
      paint = { type: 'VIDEO', videoHash: video.hash, scaleMode: 'FILL' };
    }
    let targets = fillableSelection();
    if (!targets.length) {
      const frame = figma.createFrame();
      frame.name = msg.name || 'Backdrop';
      frame.resize(msg.width, msg.height);
      const c = figma.viewport.center;
      frame.x = Math.round(c.x - msg.width / 2);
      frame.y = Math.round(c.y - msg.height / 2);
      figma.currentPage.appendChild(frame);
      figma.currentPage.selection = [frame];
      figma.viewport.scrollAndZoomIntoView([frame]);
      targets = [frame];
    }
    for (const node of targets) node.fills = [paint];
    figma.ui.postMessage({ type: 'done', message: (msg.type === 'video' ? 'Video' : 'Image') + ' placed on ' + targets.length + ' layer' + (targets.length > 1 ? 's' : '') });
  } catch (e) {
    const text = String(e && e.message || e);
    const hint = msg.type === 'video' ? ' (video fills need a paid Figma plan)' : '';
    figma.ui.postMessage({ type: 'error', message: 'Figma refused it: ' + text + hint });
  }
};
