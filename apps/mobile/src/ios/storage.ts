import { File, Paths } from 'expo-file-system';
import { decodeLocalData, initialData, type LocalData } from './plan';

const filename = 'travelverse-ios-v1.json';
export function readData(): LocalData {
  const file = new File(Paths.document, filename);
  return file.exists ? decodeLocalData(file.textSync()) : initialData;
}
export function writeData(data: LocalData) {
  const file = new File(Paths.document, filename);
  if (!file.exists) file.create();
  file.write(JSON.stringify(data));
}
