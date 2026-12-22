/** The same logical camera composition is used at all backing-store sizes. */
export const GRAPHICS_QUALITY={
  low:{label:'Low',width:1100,height:570,detail:'low'},
  medium:{label:'Medium',width:1650,height:855,detail:'balanced'},
  high:{label:'High',width:2200,height:1140,detail:'high'},
  ultra:{label:'Ultra (4K-wide)',width:3840,height:1990,detail:'high'}
} as const;
export type GraphicsQuality=keyof typeof GRAPHICS_QUALITY;
export const GRAPHICS_STORAGE='retro-flag:graphics-v1.3';
export const CAMERA_STORAGE='retro-flag:camera-v1.3';
export type CameraPreference='dynamic'|'fixed'|'broadcast';
export function parseGraphicsQuality(value:unknown):GraphicsQuality {
  return typeof value==='string'&&Object.hasOwn(GRAPHICS_QUALITY,value)?value as GraphicsQuality:'medium';
}
export function parseCameraPreference(value:unknown):CameraPreference {
  return value==='fixed'||value==='broadcast'?value:'dynamic';
}
