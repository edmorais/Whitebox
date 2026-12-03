import type { LookId } from '../core/types';
import { useGallery } from './gallery';
import { useUI } from './ui';

/** The look on screen: this viewer's override, else the gallery's, else realistic. */
export function useLook(): LookId {
  const docLook = useGallery((s) => s.doc.look);
  const override = useUI((s) => s.lookOverride);
  return override ?? docLook ?? 'realistic';
}

/**
 * Choose a look. Curators (who can edit) save it with the gallery; viewers
 * keep it as their own preference, which the gallery's look does not change.
 */
export function chooseLook(look: LookId) {
  const ui = useUI.getState();
  if (ui.viewOnly) {
    const docLook = useGallery.getState().doc.look ?? 'realistic';
    ui.set({ lookOverride: look === docLook ? null : look });
  } else {
    useGallery.getState().setLook(look);
    ui.set({ lookOverride: null });
  }
}
