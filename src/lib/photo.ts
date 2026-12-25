import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

export type PhotoShape = 'profile' | 'branch';
const sizes: Record<PhotoShape, { width: number; height: number }> = {
  profile: { width: 240, height: 240 }, branch: { width: 960, height: 540 },
};

/** Зураг сонгуулж, тогтсон хэмжээтэй JPEG data URL болгоно. Болиулбал null. */
export async function pickPhoto(shape: PhotoShape): Promise<string | null> {
  const size = sizes[shape];
  const picked = await launchImageLibraryAsync({
    // iPhone-ы тайрах цонх зөвхөн дөрвөлжин тул салбарын өргөн зурагт ашиглахгүй.
    mediaTypes: ['images'], allowsEditing: shape === 'profile', aspect: [1, 1], quality: 1,
  });
  if (picked.canceled) return null;
  const { uri, width, height } = picked.assets[0];
  const context = ImageManipulator.manipulate(uri);
  // Харьцаа таарахгүй хэсгийг голоос нь тэгш тайрна.
  const scale = Math.min(width / size.width, height / size.height);
  if (scale > 0) {
    const crop = { width: Math.floor(size.width * scale), height: Math.floor(size.height * scale) };
    context.crop({ ...crop, originX: Math.floor((width - crop.width) / 2), originY: Math.floor((height - crop.height) / 2) });
  }
  const image = await context.resize(size).renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!base64) throw new Error('no image data');
  return `data:image/jpeg;base64,${base64.replace(/^data:[^,]*,/, '')}`;
}
