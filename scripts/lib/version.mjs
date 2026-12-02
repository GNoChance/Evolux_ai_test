/** Version publiée au build (`version.json`) : permet de savoir quel commit le site sert réellement. */
import { execSync } from 'node:child_process';

const gitHeadParDefaut = () => execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();

/**
 * @param {{ env?: Record<string, string | undefined>, gitHead?: () => string, maintenant?: Date }} [options]
 * @returns {{ commit: string, construitLe: string }}
 */
export function infosVersion({ env = process.env, gitHead = gitHeadParDefaut, maintenant = new Date() } = {}) {
  let commit = env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (!commit) {
    try {
      commit = gitHead().trim();
    } catch {
      commit = '';
    }
  }
  return { commit: commit || 'inconnu', construitLe: maintenant.toISOString() };
}

/** Plugin Vite : émet `version.json` à la racine du build. */
export function pluginVersion() {
  return {
    name: 'evolux-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(infosVersion(), null, 2) });
    },
  };
}
