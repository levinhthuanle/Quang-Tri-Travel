// Frontend presentation helpers only (spec 008): no database access, no business rules. Data comes from the backend API.
export * from "./image-resolver";
export type BackgroundMusicTrack = { fileName: string; title: string; url: string; mimeType: string };
