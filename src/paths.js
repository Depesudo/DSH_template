import {homedir} from 'node:os';
import {join} from 'node:path';

function dataBase() {
  if (process.platform === 'win32') return process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support');
  return process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
}

export function getDefaultPaths(base = dataBase()) {
  const root = join(base, 'DSH-Template-Center');
  return Object.freeze({
    root,
    templateDir: join(root, 'templates'),
    outputDir: join(root, 'output'),
  });
}

export const defaultPaths = getDefaultPaths();
