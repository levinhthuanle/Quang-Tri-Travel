/** Leaflet divIcon markup for place markers (styled by .place-marker in globals.css). Icon: lucide "utensils". */
const UTENSILS_SVG =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>';

export const PLACE_MARKER_HTML = `<div class="place-marker">${UTENSILS_SVG}</div>`;
export const PLACE_MARKER_SELECTED_HTML = `<div class="place-marker place-marker-selected">${UTENSILS_SVG}</div>`;
