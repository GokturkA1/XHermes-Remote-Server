#!/usr/bin/env node
import { runCli } from './adapters/inbound/cli/cli';

export { getCliHelpText, parseCliArgs, runCli } from './adapters/inbound/cli/cli';
export type { ParsedCliOptions } from './adapters/inbound/cli/cli';

if (require.main === module) {
  runCli().catch((err) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
