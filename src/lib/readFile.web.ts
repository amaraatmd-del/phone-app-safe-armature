export const readFile = async (uri: string): Promise<ArrayBuffer | Blob> => (await fetch(uri)).blob();
