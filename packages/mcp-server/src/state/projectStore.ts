import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Logger } from '../logger.js';

export class ProjectStore {
  private baseDir: string;

  constructor(customBaseDir?: string) {
    const envDir = process.env.FOCUSFLOW_PROJECTS_DIR?.trim();
    this.baseDir = customBaseDir || (envDir ? path.resolve(envDir) : path.resolve(process.cwd(), '.focusflow', 'projects'));
  }

  /**
   * Resolves physical directory for a project ID or custom path.
   */
  resolveProjectDir(projectIdOrPath: string): string {
    // If it's an existing directory on disk (e.g. absolute path or relative to cwd)
    if (fs.existsSync(projectIdOrPath) && fs.statSync(projectIdOrPath).isDirectory()) {
      return path.resolve(process.cwd(), projectIdOrPath);
    }
    // Otherwise look up in standard .focusflow/projects/
    return path.join(this.baseDir, projectIdOrPath);
  }

  /**
   * Checks if a project exists on disk.
   */
  projectExists(projectIdOrPath: string): boolean {
    const dir = this.resolveProjectDir(projectIdOrPath);
    const configPath = path.join(dir, 'config.json');
    return fs.existsSync(configPath);
  }

  /**
   * Loads DSL config.json for a project.
   */
  loadDsl(projectIdOrPath: string): Record<string, any> {
    const dir = this.resolveProjectDir(projectIdOrPath);
    const configPath = path.join(dir, 'config.json');
    if (!fs.existsSync(configPath)) {
      throw new Error(`Project "${projectIdOrPath}" not found. File does not exist: ${configPath}`);
    }
    const content = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(content);
  }

  /**
   * Atomically saves DSL config.json to disk using a temporary file and rename.
   */
  saveDsl(projectIdOrPath: string, dsl: Record<string, any>): void {
    const dir = this.resolveProjectDir(projectIdOrPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const configPath = path.join(dir, 'config.json');
    const tmpPath = path.join(dir, `config.json.tmp.${Date.now()}`);

    fs.writeFileSync(tmpPath, JSON.stringify(dsl, null, 2), 'utf-8');
    fs.renameSync(tmpPath, configPath);
    Logger.debug(`Saved DSL atomically to: ${configPath}`);
  }

  /**
   * Initializes a new project directory structure.
   */
  initProject(projectId: string, initialDsl: Record<string, any>): { dir: string; configPath: string } {
    const dir = this.resolveProjectDir(projectId);
    const assetsDir = path.join(dir, 'assets');
    const distDir = path.join(dir, 'dist');

    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.mkdirSync(distDir, { recursive: true });

    this.saveDsl(projectId, initialDsl);

    return {
      dir,
      configPath: path.join(dir, 'config.json')
    };
  }
}
