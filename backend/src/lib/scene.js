import { config } from '../config.js';
import { HttpError } from './errors.js';

// The parts of a sketch document that are the drawing, as the text to store.
// View state (selection, zoom, collaborators) is the viewer's business.
export function sceneText(scene) {
  if (!scene || typeof scene !== 'object' || Array.isArray(scene) || !Array.isArray(scene.elements)) {
    throw new HttpError(400, 'scene must be a canvas document', 'VALIDATION');
  }
  if (scene.elements.length > 20000) throw new HttpError(400, 'That sketch has too many elements to save', 'VALIDATION');
  const serialised = JSON.stringify({
    type: 'excalidraw',
    version: 2,
    source: 'moodloom',
    elements: scene.elements,
    appState: { viewBackgroundColor: typeof scene.appState?.viewBackgroundColor === 'string' ? scene.appState.viewBackgroundColor.slice(0, 32) : '#ffffff' },
    files: scene.files && typeof scene.files === 'object' && !Array.isArray(scene.files) ? scene.files : {},
  });
  if (Buffer.byteLength(serialised) > config.limits.canvasBytes) {
    throw new HttpError(413, 'That sketch is too large to save. Remove a few large images from it.', 'FILE_TOO_LARGE');
  }
  return serialised;
}
