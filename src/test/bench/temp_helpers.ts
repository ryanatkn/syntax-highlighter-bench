import { mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_NODE_MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));

/**
 * Creates a temporary directory whose `node_modules` links to the repo's, so
 * the bare specifiers of a module written anywhere beneath it resolve as they
 * do from the repo, without the test writing into the repo's `node_modules`.
 *
 * @param prefix - the start of the directory's name in the system's temporary directory
 * @returns the directory's path; the caller removes it
 */
export const mkdtemp_with_modules = (prefix: string): string => {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	symlinkSync(REPO_NODE_MODULES, join(dir, 'node_modules'));
	return dir;
};
