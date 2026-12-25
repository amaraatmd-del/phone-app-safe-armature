import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIZE = 240;

/** Зураг сонгуулж, дөрвөлжин 240px JPEG data URL болгоно. Болиулбал null. */
export async function pickPhoto(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (picked.canceled) return null;
  const { uri, width, height } = picked.assets[0];
  const side = Math.min(width, height);
  const context = ImageManipulator.manipulate(uri);
  // Вэб дээр тайрах цонх гардаггүй тул голоос нь тайрна.
  if (side > 0 && width !== height) {
    context.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side });
  }
  const image = await context.resize({ width: SIZE, height: SIZE }).renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!base64) throw new Error('no image data');
  return `data:image/jpeg;base64,${base64.replace(/^data:[^,]*,/, '')}`;
}
