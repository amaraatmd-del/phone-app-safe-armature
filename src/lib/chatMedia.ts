import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { AppError, type LocalMedia } from './types';

const MAX_MB = 50;
const LONG_SIDE = 1600;
const videoTypes: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp' };

/** Чатад илгээх зураг эсвэл бичлэг сонгуулна. Зургийг жижигрүүлнэ, бичлэгийг хэвээр нь илгээнэ. Болиулбал null. */
export async function pickChatMedia(): Promise<LocalMedia | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 1 });
  if (picked.canceled) return null;
  const { uri, width, height, type, mimeType, fileSize, fileName } = picked.assets[0];
  if (type === 'video' || mimeType?.startsWith('video/')) {
    if (fileSize && fileSize > MAX_MB * 1024 * 1024) throw new AppError(`Бичлэг ${MAX_MB} MB-аас их байна. Богино бичлэг сонгоно уу.`);
    const byName = Object.entries(videoTypes).find(([, ext]) => (fileName ?? uri).toLowerCase().endsWith(`.${ext}`))?.[0];
    const mime = mimeType && videoTypes[mimeType] ? mimeType : byName;
    if (!mime) throw new AppError('Энэ төрлийн бичлэгийг илгээх боломжгүй. MP4 эсвэл MOV сонгоно уу.');
    return { type: 'video', uri, mime, ext: videoTypes[mime] };
  }
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > LONG_SIDE) context.resize(width >= height ? { width: LONG_SIDE } : { height: LONG_SIDE });
  const image = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { type: 'image', uri: image.uri, mime: 'image/jpeg', ext: 'jpg' };
}
