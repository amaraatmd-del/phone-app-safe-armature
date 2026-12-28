import { File } from 'expo-file-system';

/** Утасны файлыг Supabase руу илгээх хэлбэрт оруулна. Вэбийн хувилбар: readFile.web.ts */
export const readFile = (uri: string): Promise<ArrayBuffer | Blob> => new File(uri).arrayBuffer();
