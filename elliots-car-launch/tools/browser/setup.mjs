// Shared setup for the browser tests. See docs/HANDOFF.md for how to run them.
// PW  = a folder where `npm i playwright-core` was run (keep it outside this repo)
// SHELL_BIN = path to a chrome-headless-shell; OUT = where screenshots go
import { createRequire } from 'module';
import fs from 'fs'; import os from 'os'; import path from 'path';
if (!process.env.PW || !process.env.SHELL_BIN) { console.error('Set PW and SHELL_BIN first (see docs/HANDOFF.md)'); process.exit(2); }
export const { chromium } = createRequire(process.env.PW + '/')('playwright-core');
export const URL_BASE = 'http://127.0.0.1:8792', OUT = process.env.OUT || path.join(os.tmpdir(), 'car-launch-shots');
fs.mkdirSync(OUT, { recursive: true });
export const OPTS = { executablePath: process.env.SHELL_BIN, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
